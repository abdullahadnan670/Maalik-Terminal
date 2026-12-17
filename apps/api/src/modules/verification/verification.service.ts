import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AgentVerificationStatus,
  UserRole,
  VerificationDocumentStatus,
  VerificationDocumentType,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { SmtpMailerService } from '../saved-searches/smtp-mailer.service';
import { S3StorageService } from '../storage/storage.service';
import {
  CreateVerificationUploadDto,
  ListVerificationDocumentsQueryDto,
  MAX_VERIFICATION_DOC_BYTES,
  ReviewVerificationDocumentDto,
} from './verification.dto';

const SIGNED_VIEW_TTL_SECONDS = 120;

function extensionForContentType(contentType: string): string {
  switch (contentType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'application/pdf':
      return 'pdf';
    default:
      return 'bin';
  }
}

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
    private readonly mailer: SmtpMailerService,
  ) {}

  listOwnDocuments(userId: string) {
    return this.prisma.verificationDocument.findMany({
      where: { ownerUserId: userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        type: true,
        contentType: true,
        sizeBytes: true,
        status: true,
        reviewNote: true,
        reviewedAt: true,
        createdAt: true,
      },
    });
  }

  async createUpload(userId: string, dto: CreateVerificationUploadDto) {
    const ext = extensionForContentType(dto.contentType);
    const storageKey = `verification/${userId}/${randomUUID()}.${ext}`;

    const uploadUrl = await this.storage.createPrivateUploadUrl(
      storageKey,
      dto.contentType,
      dto.sizeBytes,
    );

    const document = await this.prisma.verificationDocument.create({
      data: {
        ownerUserId: userId,
        type: dto.type,
        storageKey,
        contentType: dto.contentType,
        sizeBytes: dto.sizeBytes,
        status: VerificationDocumentStatus.uploading,
      },
      select: {
        id: true,
        type: true,
        contentType: true,
        sizeBytes: true,
        status: true,
        createdAt: true,
      },
    });

    return { document, uploadUrl };
  }

  async completeUpload(userId: string, documentId: string) {
    const document = await this.prisma.verificationDocument.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        ownerUserId: true,
        storageKey: true,
        contentType: true,
        status: true,
      },
    });
    if (!document) {
      throw new NotFoundException('Verification document not found');
    }
    if (document.ownerUserId !== userId) {
      throw new ForbiddenException('You can only complete your own upload');
    }
    if (document.status !== VerificationDocumentStatus.uploading) {
      throw new BadRequestException('This upload has already been submitted');
    }

    const metadata = await this.storage.getPrivateObjectMetadata(
      document.storageKey,
    );
    if (!metadata || !metadata.contentLength) {
      throw new BadRequestException('Uploaded document file was not found');
    }
    if (metadata.contentLength > MAX_VERIFICATION_DOC_BYTES) {
      throw new BadRequestException('Document exceeds the 10 MB size limit');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.verificationDocument.update({
        where: { id: documentId },
        data: {
          status: VerificationDocumentStatus.pending,
          sizeBytes: metadata.contentLength,
        },
        select: {
          id: true,
          type: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.agentProfile.updateMany({
        where: {
          userId,
          verificationStatus: {
            in: [
              AgentVerificationStatus.none,
              AgentVerificationStatus.rejected,
            ],
          },
        },
        data: { verificationStatus: AgentVerificationStatus.pending },
      });

      return updated;
    });
  }

  listForModeration(query: ListVerificationDocumentsQueryDto) {
    const status = query.status ?? VerificationDocumentStatus.pending;
    const limit = query.limit ?? 20;
    return this.prisma.verificationDocument.findMany({
      where: { status },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: {
        id: true,
        ownerUserId: true,
        type: true,
        contentType: true,
        sizeBytes: true,
        status: true,
        reviewNote: true,
        reviewedAt: true,
        createdAt: true,
        owner: {
          select: {
            id: true,
            name: true,
            agentProfile: {
              select: {
                id: true,
                agencyName: true,
                verificationStatus: true,
              },
            },
          },
        },
      },
    });
  }

  async getSignedViewUrl(moderatorUserId: string, documentId: string) {
    const document = await this.prisma.verificationDocument.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        ownerUserId: true,
        type: true,
        storageKey: true,
        status: true,
      },
    });
    if (!document) {
      throw new NotFoundException('Verification document not found');
    }

    const signedUrl = await this.storage.getPrivateObjectUrl(
      document.storageKey,
      SIGNED_VIEW_TTL_SECONDS,
    );

    await this.prisma.auditLog.create({
      data: {
        actorUserId: moderatorUserId,
        action: 'verification.document.viewed',
        entityType: 'verification_document',
        entityId: document.id,
        metadata: {
          ownerUserId: document.ownerUserId,
          documentType: document.type,
          expiresInSeconds: SIGNED_VIEW_TTL_SECONDS,
        },
      },
    });

    return {
      documentId: document.id,
      signedUrl,
      expiresInSeconds: SIGNED_VIEW_TTL_SECONDS,
    };
  }

  async reviewDocument(
    moderatorUserId: string,
    documentId: string,
    dto: ReviewVerificationDocumentDto,
  ) {
    if (dto.status === 'rejected' && !dto.reviewNote) {
      throw new BadRequestException(
        'A review note is required when rejecting a document',
      );
    }

    const document = await this.prisma.verificationDocument.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        ownerUserId: true,
        type: true,
        status: true,
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            roles: true,
            agentProfile: {
              select: { id: true, verificationStatus: true },
            },
          },
        },
      },
    });
    if (!document) {
      throw new NotFoundException('Verification document not found');
    }
    if (document.status !== VerificationDocumentStatus.pending) {
      throw new BadRequestException('Only pending documents can be reviewed');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.verificationDocument.update({
        where: { id: documentId },
        data: {
          status: dto.status,
          reviewedByUserId: moderatorUserId,
          reviewNote: dto.reviewNote ?? null,
          reviewedAt: new Date(),
        },
        select: {
          id: true,
          ownerUserId: true,
          type: true,
          status: true,
          reviewNote: true,
          reviewedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: moderatorUserId,
          action:
            dto.status === 'approved'
              ? 'verification.document.approved'
              : 'verification.document.rejected',
          entityType: 'verification_document',
          entityId: document.id,
          metadata: {
            ownerUserId: document.ownerUserId,
            documentType: document.type,
            reviewNote: dto.reviewNote ?? null,
          },
        },
      });

      let agentVerified = false;
      if (document.owner.agentProfile) {
        if (dto.status === 'approved') {
          const approvedDocs = await tx.verificationDocument.findMany({
            where: {
              ownerUserId: document.ownerUserId,
              status: VerificationDocumentStatus.approved,
            },
            select: { type: true },
          });
          const approvedTypes = new Set(approvedDocs.map((d) => d.type));
          if (
            approvedTypes.has(VerificationDocumentType.cnic_front) &&
            approvedTypes.has(VerificationDocumentType.cnic_back)
          ) {
            await tx.agentProfile.update({
              where: { id: document.owner.agentProfile.id },
              data: {
                verificationStatus: AgentVerificationStatus.verified,
                verifiedAt: new Date(),
              },
            });
            if (!document.owner.roles.includes(UserRole.agent)) {
              await tx.user.update({
                where: { id: document.ownerUserId },
                data: { roles: [...document.owner.roles, UserRole.agent] },
              });
            }
            agentVerified = true;
          }
        } else if (
          document.owner.agentProfile.verificationStatus ===
          AgentVerificationStatus.pending
        ) {
          await tx.agentProfile.update({
            where: { id: document.owner.agentProfile.id },
            data: { verificationStatus: AgentVerificationStatus.rejected },
          });
        }
      }

      return { ...updated, agentVerified };
    });

    if (document.owner.email) {
      const subject =
        dto.status === 'approved'
          ? 'Your verification document was approved'
          : 'Action required: your verification document was rejected';
      const body =
        dto.status === 'approved'
          ? `Hello ${document.owner.name ?? 'User'},\n\nYour ${document.type} verification document has been approved.${result.agentVerified ? ' Your Verified badge is now active.' : ''}`
          : `Hello ${document.owner.name ?? 'User'},\n\nYour ${document.type} verification document was rejected.\nReason: ${dto.reviewNote}\n\nPlease upload a clearer document to complete verification.`;
      try {
        await this.mailer.sendText(document.owner.email, subject, body);
      } catch {
        this.logger.warn(
          `Failed to send verification decision email for document ${document.id}`,
        );
      }
    }

    return result;
  }
}
