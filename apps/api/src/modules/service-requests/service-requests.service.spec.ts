import { ForbiddenException } from '@nestjs/common';
import { ProviderVerificationStatus } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import type { SmtpMailerService } from '../saved-searches/smtp-mailer.service';
import type { S3StorageService } from '../storage/storage.service';
import { ServiceRequestsService } from './service-requests.service';

describe('ServiceRequestsService', () => {
  const buildDeps = () => ({
    prisma: {
      serviceCategory: { findFirst: jest.fn() },
      property: { findFirst: jest.fn() },
      serviceRequest: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      providerProfile: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      notification: {
        createMany: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
    },
    storage: {
      createPrivateUploadUrl: jest
        .fn()
        .mockResolvedValue('https://minio.local/upload'),
      getPrivateObjectUrl: jest
        .fn()
        .mockResolvedValue('https://minio.local/view'),
    },
    mailer: {
      sendText: jest.fn().mockResolvedValue(undefined),
    },
  });

  it('notifies matching verified providers by both in-app notification and email', async () => {
    const { prisma, storage, mailer } = buildDeps();
    prisma.serviceCategory.findFirst.mockResolvedValue({
      id: 'cat-1',
      slug: 'electrician',
      nameEn: 'Electrician',
    });
    prisma.serviceRequest.create.mockResolvedValue({
      id: 'req-1',
      userId: 'owner-1',
      propertyId: null,
      description: 'Circuit breaker keeps tripping in kitchen',
      address: 'House 12, Street 4, F-11',
      areaName: 'F-11',
      preferredDate: new Date('2026-12-15T10:00:00Z'),
      budgetPkr: 5000,
      status: 'open',
      createdAt: new Date(),
      category: {
        id: 'cat-1',
        slug: 'electrician',
        nameEn: 'Electrician',
        nameUr: 'الیکٹریشن',
      },
    });
    prisma.providerProfile.findMany.mockResolvedValue([
      {
        userId: 'prov-match',
        serviceAreas: ['F-10', 'F-11'],
        user: { email: 'match@example.com', name: 'Bilal' },
      },
      {
        userId: 'prov-other-area',
        serviceAreas: ['Bahria Town'],
        user: { email: 'other@example.com', name: 'Other' },
      },
    ]);

    const service = new ServiceRequestsService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    const result = await service.create('owner-1', {
      categorySlug: 'electrician',
      description: 'Circuit breaker keeps tripping in kitchen',
      address: 'House 12, Street 4, F-11',
      areaName: 'F-11',
      preferredDate: '2026-12-15T10:00:00Z',
      budgetPkr: 5000,
    });

    expect(result.notifiedProviderCount).toBe(1);
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
    expect(mailer.sendText).toHaveBeenCalledTimes(1);
    expect(mailer.sendText).toHaveBeenCalledWith(
      'match@example.com',
      expect.stringContaining('Electrician'),
      expect.stringContaining('F-11'),
    );
  });

  it('denies access to a non-owner, non-matching user', async () => {
    const { prisma, storage, mailer } = buildDeps();
    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      userId: 'owner-1',
      propertyId: null,
      description: 'Pipe leak under sink',
      address: 'F-11',
      areaName: 'F-11',
      preferredDate: new Date(),
      budgetPkr: null,
      photoKeys: [],
      status: 'open',
      createdAt: new Date(),
      category: {
        id: 'cat-2',
        slug: 'plumber',
        nameEn: 'Plumber',
        nameUr: 'پلمبر',
      },
    });
    prisma.providerProfile.findUnique.mockResolvedValue({
      verificationStatus: ProviderVerificationStatus.verified,
      categories: ['electrician'],
      serviceAreas: ['F-11'],
    });

    const service = new ServiceRequestsService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    await expect(service.getById('other-user', 'req-1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows a matching verified provider to view the service request', async () => {
    const { prisma, storage, mailer } = buildDeps();
    prisma.serviceRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      userId: 'owner-1',
      propertyId: null,
      description: 'Pipe leak under sink',
      address: 'F-11',
      areaName: 'F-11',
      preferredDate: new Date(),
      budgetPkr: null,
      photoKeys: [],
      status: 'open',
      createdAt: new Date(),
      category: {
        id: 'cat-2',
        slug: 'plumber',
        nameEn: 'Plumber',
        nameUr: 'پلمبر',
      },
    });
    prisma.providerProfile.findUnique.mockResolvedValue({
      verificationStatus: ProviderVerificationStatus.verified,
      categories: ['plumber'],
      serviceAreas: ['F-11'],
    });

    const service = new ServiceRequestsService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    const result = await service.getById('matching-provider', 'req-1');
    expect(result.id).toBe('req-1');
  });

  it('validates Phase 3 shifting, renovation, and interior-design details with zod', async () => {
    const { prisma, storage, mailer } = buildDeps();
    const service = new ServiceRequestsService(
      prisma as unknown as PrismaService,
      storage as unknown as S3StorageService,
      mailer as unknown as SmtpMailerService,
    );

    // Invalid shifting details rejected
    prisma.serviceCategory.findFirst.mockResolvedValueOnce({
      id: 'cat-shift',
      slug: 'shifting',
      nameEn: 'Home shifting',
    });
    await expect(
      service.create('owner-1', {
        categorySlug: 'shifting',
        description: 'Moving a 3 bedroom house from F-11 to DHA Phase 2',
        address: 'F-11/2 Islamabad',
        areaName: 'F-11',
        preferredDate: '2026-12-20T09:00:00Z',
        details: { fromAddress: 'A', unknownField: true },
      }),
    ).rejects.toThrow(/Invalid shifting details/);

    // Valid renovation details accepted
    prisma.serviceCategory.findFirst.mockResolvedValueOnce({
      id: 'cat-reno',
      slug: 'renovation',
      nameEn: 'Renovation',
    });
    prisma.serviceRequest.create.mockResolvedValueOnce({
      id: 'req-reno',
      userId: 'owner-1',
      propertyId: null,
      description: 'Complete kitchen and bathroom remodeling in F-10',
      address: 'Street 7, F-10/3',
      areaName: 'F-10',
      preferredDate: new Date('2026-12-22T10:00:00Z'),
      budgetPkr: 800000,
      status: 'open',
      createdAt: new Date(),
      category: {
        id: 'cat-reno',
        slug: 'renovation',
        nameEn: 'Renovation',
        nameUr: 'تزئین و تعمیر',
      },
    });
    prisma.providerProfile.findMany.mockResolvedValueOnce([]);

    const reno = await service.create('owner-1', {
      categorySlug: 'renovation',
      description: 'Complete kitchen and bathroom remodeling in F-10',
      address: 'Street 7, F-10/3',
      areaName: 'F-10',
      preferredDate: '2026-12-22T10:00:00Z',
      details: {
        scope: ['kitchen', 'bathroom'],
        budgetMinPkr: 500000,
        budgetMaxPkr: 900000,
        timelineWeeks: 6,
        siteVisitRequested: true,
      },
    });
    expect(reno.id).toBe('req-reno');
  });
});
