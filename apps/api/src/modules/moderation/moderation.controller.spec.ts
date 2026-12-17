import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthService } from '../auth/firebase-auth.service';
import type { AuthenticatedUser, FirebaseIdentity } from '../auth/auth.types';
import { ModerationModule } from './moderation.module';

describe('ModerationController', () => {
  let app: INestApplication<Server>;
  let currentRole: 'user' | 'moderator' | 'admin' = 'moderator';
  const identity: FirebaseIdentity = { uid: 'firebase-moderator-1' };
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const property = {
    id: '00000000-0000-4000-8000-000000000001',
    purpose: 'sale',
    type: 'house',
    title: 'Family home',
    description: 'A spacious family home.',
    pricePkr: 25_000_000,
    areaValue: 10,
    areaUnit: 'marla',
    bedrooms: 4,
    bathrooms: 3,
    furnished: false,
    amenities: [],
    address: null,
    status: 'pending',
    moderationReason: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    area: { name: 'F-6', city: 'Islamabad' },
  };
  const prisma = {
    user: {
      findUnique: jest.fn<
        Promise<AuthenticatedUser>,
        [Prisma.UserFindUniqueArgs]
      >(),
    },
    property: {
      findFirst: jest.fn<Promise<unknown>, [Prisma.PropertyFindFirstArgs]>(),
      findMany: jest.fn<Promise<unknown[]>, [Prisma.PropertyFindManyArgs]>(),
      updateMany: jest.fn<
        Promise<{ count: number }>,
        [Prisma.PropertyUpdateManyArgs]
      >(),
    },
    auditLog: {
      create: jest.fn<Promise<unknown>, [Prisma.AuditLogCreateArgs]>(),
    },
    listingFlag: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    $transaction: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        ModerationModule,
      ],
    })
      .overrideProvider(FirebaseAuthService)
      .useValue(firebaseAuth)
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    currentRole = 'moderator';
    firebaseAuth.verifyIdToken.mockResolvedValue(identity);
    prisma.user.findUnique.mockImplementation(() =>
      Promise.resolve({
        id: 'database-moderator-1',
        firebaseUid: identity.uid,
        email: null,
        name: 'Moderator',
        avatarUrl: null,
        roles: [currentRole],
        language: 'en',
        status: 'active',
        deletedAt: null,
      }),
    );
    prisma.property.findFirst.mockResolvedValue({ id: property.id });
    prisma.property.findMany.mockResolvedValue([property]);
    prisma.property.updateMany.mockResolvedValue({ count: 1 });
    prisma.auditLog.create.mockResolvedValue({ id: 'audit-1' });
    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof prisma) => Promise<unknown>) =>
        callback(prisma),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication and moderator/admin authorization', async () => {
    await request(app.getHttpServer())
      .get('/admin/moderation/properties')
      .expect(401);

    currentRole = 'user';
    await request(app.getHttpServer())
      .get('/admin/moderation/properties')
      .set('Authorization', 'Bearer valid-token')
      .expect(403);
  });

  it('returns a bounded page containing only pending, non-deleted properties', async () => {
    const result = await request(app.getHttpServer())
      .get('/admin/moderation/properties?limit=1')
      .set('Authorization', 'Bearer valid-token')
      .expect(200);

    const body = result.body as { items: unknown[] };
    expect(body.items).toHaveLength(1);
    expect(prisma.property.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { status: 'pending', deletedAt: null },
      take: 2,
    });
  });

  it('approves a pending property and records the actor and decision atomically', async () => {
    await request(app.getHttpServer())
      .post(`/admin/moderation/properties/${property.id}/approve`)
      .set('Authorization', 'Bearer valid-token')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id: property.id, status: 'active' });
      });

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.property.updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: property.id, status: 'pending', deletedAt: null },
      data: { status: 'active', moderationReason: null },
    });
    expect(prisma.auditLog.create.mock.calls[0]?.[0]?.data).toMatchObject({
      actorUserId: 'database-moderator-1',
      action: 'property.approved',
      entityType: 'property',
      entityId: property.id,
    });
  });

  it('requires a rejection reason and stores it with an audit decision', async () => {
    await request(app.getHttpServer())
      .post(`/admin/moderation/properties/${property.id}/reject`)
      .set('Authorization', 'Bearer valid-token')
      .send({ reason: 'No' })
      .expect(400);

    expect(prisma.auditLog.create).not.toHaveBeenCalled();

    await request(app.getHttpServer())
      .post(`/admin/moderation/properties/${property.id}/reject`)
      .set('Authorization', 'Bearer valid-token')
      .send({ reason: 'Please provide proof of ownership.' })
      .expect(200);

    expect(prisma.property.updateMany.mock.calls[0]?.[0]?.data).toMatchObject({
      status: 'rejected',
      moderationReason: 'Please provide proof of ownership.',
    });
    expect(prisma.auditLog.create.mock.calls[0]?.[0]?.data).toMatchObject({
      action: 'property.rejected',
      metadata: { previousStatus: 'pending', newStatus: 'rejected' },
    });
  });

  it('rejects a second decision after a property leaves the pending state', async () => {
    prisma.property.updateMany.mockResolvedValue({ count: 0 });
    prisma.property.findFirst.mockResolvedValue({ id: property.id });

    await request(app.getHttpServer())
      .post(`/admin/moderation/properties/${property.id}/approve`)
      .set('Authorization', 'Bearer valid-token')
      .expect(409);

    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
