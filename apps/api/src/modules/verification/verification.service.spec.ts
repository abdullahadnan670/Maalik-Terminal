import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  AgentVerificationStatus,
  UserRole,
  VerificationDocumentStatus,
  VerificationDocumentType,
} from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import type { SmtpMailerService } from '../saved-searches/smtp-mailer.service';
import type { S3StorageService } from '../storage/storage.service';
import { VerificationService } from './verification.service';

describe('VerificationService', () => {
  const buildDeps = () => {
    const tx = {
      verificationDocument: { update: jest.fn(), findMany: jest.fn() },
      auditLog: { create: jest.fn() },
      agentProfile: { update: jest.fn(), updateMany: jest.fn() },
      user: { update: jest.fn() },
    };
    const prisma = {
      verificationDocument: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    };
    const storage = {
      createPrivateUploadUrl: jest
        .fn()
        .mockResolvedValue('https://minio.local/private-upload'),
      getPrivateObjectUrl: jest
        .fn()
        .mockResolvedValue('https://minio.local/signed-view'),
      getPrivateObjectMetadata: jest.fn(),
    };
    const mailer = {
      sendText: jest.fn().mockResolvedValue(undefined),
    };
    return { tx, prisma, storage, mailer };
  };

  it('stores uploads in private bucket and omits storageKey from user response', async () => {
    const { prisma, storage, mailer } = buildDeps();
    prisma.verificationDocument.create.mockResolvedValue({
      id: 'doc-1',
      type: VerificationDocumentType.cnic_front,
      contentType: 'image/jpeg',
      sizeBytes: 12000,
      status: VerificationDocumentStatus.uploading,
      createdAt: new Date(),
    });
    const service = new VerificationService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    const result = await service.createUpload('user-1', {
      type: VerificationDocumentType.cnic_front,
      contentType: 'image/jpeg',
      sizeBytes: 12000,
    });

    expect(storage.createPrivateUploadUrl).toHaveBeenCalledWith(
      expect.stringMatching(/^verification\/user-1\/.+\.jpg$/),
      'image/jpeg',
      12000,
    );
    expect(result.uploadUrl).toBe('https://minio.local/private-upload');
    expect('storageKey' in result.document).toBe(false);
  });

  it('rejects another user from completing an upload they do not own', async () => {
    const { prisma, storage, mailer } = buildDeps();
    prisma.verificationDocument.findUnique.mockResolvedValue({
      id: 'doc-1',
      ownerUserId: 'user-a',
      storageKey: 'verification/user-a/file.jpg',
      contentType: 'image/jpeg',
      status: VerificationDocumentStatus.uploading,
    });
    const service = new VerificationService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    await expect(
      service.completeUpload('user-b', 'doc-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('issues a short-lived signed URL and audits moderator document access', async () => {
    const { prisma, storage, mailer } = buildDeps();
    prisma.verificationDocument.findUnique.mockResolvedValue({
      id: 'doc-1',
      ownerUserId: 'user-a',
      type: VerificationDocumentType.cnic_front,
      storageKey: 'verification/user-a/file.jpg',
      status: VerificationDocumentStatus.pending,
    });
    const service = new VerificationService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    const result = await service.getSignedViewUrl('mod-1', 'doc-1');

    expect(storage.getPrivateObjectUrl).toHaveBeenCalledWith(
      'verification/user-a/file.jpg',
      120,
    );
    expect(result.expiresInSeconds).toBe(120);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it('requires a review note when rejecting a verification document', async () => {
    const { prisma, storage, mailer } = buildDeps();
    const service = new VerificationService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    await expect(
      service.reviewDocument('mod-1', 'doc-1', { status: 'rejected' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('activates Verified badge, audits decision, and emails user when CNIC front & back are approved', async () => {
    const { prisma, tx, storage, mailer } = buildDeps();
    prisma.verificationDocument.findUnique.mockResolvedValue({
      id: 'doc-2',
      ownerUserId: 'user-a',
      type: VerificationDocumentType.cnic_back,
      status: VerificationDocumentStatus.pending,
      owner: {
        id: 'user-a',
        email: 'agent@example.com',
        name: 'Tariq',
        roles: [UserRole.user],
        agentProfile: {
          id: 'agent-1',
          verificationStatus: AgentVerificationStatus.pending,
        },
      },
    });
    tx.verificationDocument.update.mockResolvedValue({
      id: 'doc-2',
      ownerUserId: 'user-a',
      type: VerificationDocumentType.cnic_back,
      status: VerificationDocumentStatus.approved,
      reviewNote: null,
      reviewedAt: new Date(),
    });
    tx.verificationDocument.findMany.mockResolvedValue([
      { type: VerificationDocumentType.cnic_front },
      { type: VerificationDocumentType.cnic_back },
    ]);
    const service = new VerificationService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    const result = await service.reviewDocument('mod-1', 'doc-2', {
      status: 'approved',
    });

    expect(result.agentVerified).toBe(true);
    expect(tx.agentProfile.update).toHaveBeenCalledTimes(1);
    const agentCall = tx.agentProfile.update.mock.calls[0] as [
      {
        where: { id: string };
        data: { verificationStatus: AgentVerificationStatus };
      },
    ];
    expect(agentCall[0].where.id).toBe('agent-1');
    expect(agentCall[0].data.verificationStatus).toBe(
      AgentVerificationStatus.verified,
    );
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
    expect(mailer.sendText).toHaveBeenCalledWith(
      'agent@example.com',
      'Your verification document was approved',
      expect.stringContaining('Verified badge is now active'),
    );
  });
});
