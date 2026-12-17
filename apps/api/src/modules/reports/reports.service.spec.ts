import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ReportTargetType } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  const buildPrisma = () => {
    const tx = {
      report: { create: jest.fn(), update: jest.fn() },
      auditLog: { create: jest.fn() },
      user: { update: jest.fn() },
    };
    return {
      tx,
      prisma: {
        property: { findFirst: jest.fn(), findUnique: jest.fn() },
        user: { findUnique: jest.fn() },
        conversation: { findUnique: jest.fn() },
        report: {
          findUnique: jest.fn(),
          findFirst: jest.fn(),
          findMany: jest.fn(),
        },
        $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
          fn(tx),
        ),
      },
    };
  };

  it('rejects self-reporting', async () => {
    const { prisma } = buildPrisma();
    const service = new ReportsService(prisma as unknown as PrismaService);

    await expect(
      service.create('user-1', {
        targetType: ReportTargetType.user,
        targetId: 'user-1',
        reason: 'spam',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects non-participants from reporting a conversation', async () => {
    const { prisma } = buildPrisma();
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      buyerUserId: 'user-a',
      sellerUserId: 'user-b',
    });
    const service = new ReportsService(prisma as unknown as PrismaService);

    await expect(
      service.create('user-c', {
        targetType: ReportTargetType.conversation,
        targetId: 'conv-1',
        reason: 'abuse',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('audits report review and suspends target user when requested', async () => {
    const { prisma, tx } = buildPrisma();
    prisma.report.findUnique.mockResolvedValue({
      id: 'rep-1',
      targetType: ReportTargetType.property,
      targetId: 'prop-1',
      status: 'open',
    });
    prisma.property.findUnique.mockResolvedValue({ ownerUserId: 'owner-1' });
    tx.report.update.mockResolvedValue({
      id: 'rep-1',
      status: 'resolved',
      reviewNote: 'Fake listing',
      reviewedAt: new Date(),
    });
    const service = new ReportsService(prisma as unknown as PrismaService);

    const result = await service.review('mod-1', 'rep-1', {
      status: 'resolved',
      reviewNote: 'Fake listing',
      suspendTargetUser: true,
    });

    expect(result.suspendedUserId).toBe('owner-1');
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'owner-1' },
      data: { status: 'suspended' },
    });
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
  });
});
