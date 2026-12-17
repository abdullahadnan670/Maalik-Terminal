import { BadRequestException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  const buildPrisma = () => {
    const tx = {
      user: { update: jest.fn() },
      agentProfile: { update: jest.fn() },
      serviceCategory: { create: jest.fn(), update: jest.fn() },
      featureFlag: { upsert: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    return {
      tx,
      prisma: {
        user: { findUnique: jest.fn(), findMany: jest.fn() },
        agentProfile: { findUnique: jest.fn(), findMany: jest.fn() },
        serviceCategory: { findUnique: jest.fn(), findMany: jest.fn() },
        featureFlag: { findMany: jest.fn() },
        auditLog: { findMany: jest.fn() },
        $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
          fn(tx),
        ),
      },
    };
  };

  it('masks user phone numbers when listing users', async () => {
    const { prisma } = buildPrisma();
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u1',
        name: 'Ali',
        email: 'ali@example.com',
        phone: '+923001234567',
        roles: [UserRole.user],
        status: 'active',
        createdAt: new Date(),
      },
    ]);
    const service = new AdminService(prisma as unknown as PrismaService);

    const result = await service.listUsers({});
    expect(result.items[0]?.phone).toBe('*********4567');
  });

  it('prevents an admin from suspending themselves', async () => {
    const { prisma } = buildPrisma();
    const service = new AdminService(prisma as unknown as PrismaService);

    await expect(
      service.updateUserStatus('admin-1', 'admin-1', { status: 'suspended' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('verifies a pending agent, grants agent role, and writes an audit log', async () => {
    const { prisma, tx } = buildPrisma();
    prisma.agentProfile.findUnique.mockResolvedValue({
      id: 'agent-1',
      userId: 'user-2',
      verificationStatus: 'pending',
      user: { roles: [UserRole.user] },
    });
    tx.agentProfile.update.mockResolvedValue({
      id: 'agent-1',
      userId: 'user-2',
      agencyName: 'Islamabad Homes',
      verificationStatus: 'verified',
      verifiedAt: new Date(),
    });
    const service = new AdminService(prisma as unknown as PrismaService);

    await service.verifyAgent('admin-1', 'agent-1', { status: 'verified' });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-2' },
      data: { roles: [UserRole.user, UserRole.agent] },
    });
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
    const auditCall = tx.auditLog.create.mock.calls[0] as [
      { data: { actorUserId: string; action: string } },
    ];
    expect(auditCall[0].data.actorUserId).toBe('admin-1');
    expect(auditCall[0].data.action).toBe('admin.agent.verified');
  });
});
