import { BadRequestException } from '@nestjs/common';
import { ProviderVerificationStatus, UserRole } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { ProvidersService } from './providers.service';

describe('ProvidersService', () => {
  const buildPrisma = () => {
    const tx = {
      providerProfile: { update: jest.fn() },
      user: { update: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    return {
      tx,
      prisma: {
        serviceCategory: { findMany: jest.fn() },
        featureFlag: { findUnique: jest.fn() },
        providerProfile: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
          findUnique: jest.fn(),
          upsert: jest.fn(),
        },
        $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
          fn(tx),
        ),
      },
    };
  };

  it('rejects unknown or inactive service categories during provider onboarding', async () => {
    const { prisma } = buildPrisma();
    prisma.serviceCategory.findMany.mockResolvedValue([
      { slug: 'electrician' },
    ]);
    const service = new ProvidersService(prisma as unknown as PrismaService);

    await expect(
      service.apply('user-1', {
        businessName: 'Islamabad Spark',
        categories: ['electrician', 'unknown-cat'],
        serviceAreas: ['F-11'],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('hides unverified providers publicly by default', async () => {
    const { prisma } = buildPrisma();
    prisma.featureFlag.findUnique.mockResolvedValue(null);
    prisma.providerProfile.findMany.mockResolvedValue([]);
    const service = new ProvidersService(prisma as unknown as PrismaService);

    await service.listPublic({ category: 'electrician' });

    const call = prisma.providerProfile.findMany.mock.calls[0] as [
      { where: { verificationStatus: ProviderVerificationStatus } },
    ];
    expect(call[0].where.verificationStatus).toBe(
      ProviderVerificationStatus.verified,
    );
  });

  it('allows pending providers publicly when verification flag is disabled', async () => {
    const { prisma } = buildPrisma();
    prisma.featureFlag.findUnique.mockResolvedValue({ enabled: false });
    prisma.providerProfile.findMany.mockResolvedValue([]);
    const service = new ProvidersService(prisma as unknown as PrismaService);

    await service.listPublic({ category: 'plumber' });

    const call = prisma.providerProfile.findMany.mock.calls[0] as [
      { where: { verificationStatus: { in: ProviderVerificationStatus[] } } },
    ];
    expect(call[0].where.verificationStatus.in).toContain(
      ProviderVerificationStatus.pending,
    );
  });

  it('verifies a provider, grants provider role, and audits the decision', async () => {
    const { prisma, tx } = buildPrisma();
    prisma.providerProfile.findUnique.mockResolvedValue({
      id: 'prov-1',
      userId: 'user-2',
      verificationStatus: ProviderVerificationStatus.pending,
      user: { roles: [UserRole.user] },
    });
    tx.providerProfile.update.mockResolvedValue({
      id: 'prov-1',
      userId: 'user-2',
      businessName: 'Capital Plumbers',
      verificationStatus: ProviderVerificationStatus.verified,
      verifiedAt: new Date(),
    });
    const service = new ProvidersService(prisma as unknown as PrismaService);

    await service.verifyProvider('mod-1', 'prov-1', { status: 'verified' });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-2' },
      data: { roles: [UserRole.user, UserRole.provider] },
    });
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });
});
