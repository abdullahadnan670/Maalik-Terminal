import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReportStatus, ReportTargetType, UserStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateReportDto } from './create-report.dto';
import { ListReportsQueryDto } from './list-reports-query.dto';
import { ReviewReportDto } from './review-report.dto';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(reporterUserId: string, dto: CreateReportDto) {
    if (dto.targetType === ReportTargetType.property) {
      const property = await this.prisma.property.findFirst({
        where: { id: dto.targetId, deletedAt: null },
        select: { id: true },
      });
      if (!property) throw new NotFoundException('Property not found');
    } else if (dto.targetType === ReportTargetType.user) {
      if (dto.targetId === reporterUserId) {
        throw new BadRequestException('You cannot report yourself');
      }
      const user = await this.prisma.user.findUnique({
        where: { id: dto.targetId },
        select: { id: true },
      });
      if (!user) throw new NotFoundException('User not found');
    } else if (dto.targetType === ReportTargetType.conversation) {
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: dto.targetId },
        select: { id: true, buyerUserId: true, sellerUserId: true },
      });
      if (!conversation) throw new NotFoundException('Conversation not found');
      if (
        conversation.buyerUserId !== reporterUserId &&
        conversation.sellerUserId !== reporterUserId
      ) {
        throw new ForbiddenException(
          'Only participants can report a conversation',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.create({
        data: {
          reporterUserId,
          targetType: dto.targetType,
          targetId: dto.targetId,
          reason: dto.reason,
          details: dto.details ?? null,
        },
        select: {
          id: true,
          targetType: true,
          targetId: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: reporterUserId,
          action: 'report.created',
          entityType: 'report',
          entityId: report.id,
          metadata: {
            targetType: dto.targetType,
            targetId: dto.targetId,
            reason: dto.reason,
          },
        },
      });
      return report;
    });
  }

  async list(query: ListReportsQueryDto) {
    const limit = query.limit ?? 20;
    const status = query.status ?? ReportStatus.open;
    const cursor = query.cursor
      ? await this.prisma.report.findFirst({
          where: { id: query.cursor, status },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid report cursor');
    }

    const rows = await this.prisma.report.findMany({
      where: {
        status,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        details: true,
        status: true,
        reviewNote: true,
        reviewedAt: true,
        createdAt: true,
        reporter: { select: { id: true, name: true } },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page,
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async review(reviewerId: string, reportId: string, dto: ReviewReportDto) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        targetType: true,
        targetId: true,
        status: true,
      },
    });
    if (!report) throw new NotFoundException('Report not found');

    let targetUserId: string | null = null;
    if (dto.suspendTargetUser) {
      if (report.targetType === ReportTargetType.user) {
        targetUserId = report.targetId;
      } else if (report.targetType === ReportTargetType.property) {
        const property = await this.prisma.property.findUnique({
          where: { id: report.targetId },
          select: { ownerUserId: true },
        });
        targetUserId = property?.ownerUserId ?? null;
      }
      if (targetUserId === reviewerId) {
        throw new BadRequestException('You cannot suspend your own account');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.report.update({
        where: { id: reportId },
        data: {
          status: dto.status,
          reviewNote: dto.reviewNote ?? null,
          reviewedByUserId: reviewerId,
          reviewedAt: new Date(),
        },
        select: {
          id: true,
          status: true,
          reviewNote: true,
          reviewedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: reviewerId,
          action: 'report.reviewed',
          entityType: 'report',
          entityId: reportId,
          metadata: {
            status: dto.status,
            reviewNote: dto.reviewNote ?? null,
            suspendedTargetUserId: targetUserId,
          },
        },
      });

      if (targetUserId) {
        await tx.user.update({
          where: { id: targetUserId },
          data: { status: UserStatus.suspended },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: reviewerId,
            action: 'user.suspended',
            entityType: 'user',
            entityId: targetUserId,
            metadata: {
              reportId,
              reason: dto.reviewNote ?? 'Suspended via abuse report review',
            },
          },
        });
      }

      return { ...updated, suspendedUserId: targetUserId };
    });
  }
}
