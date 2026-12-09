import { INestApplication, ValidationPipe } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import type { AuthenticatedUser, FirebaseIdentity } from '../auth/auth.types';
import { FirebaseAuthService } from '../auth/firebase-auth.service';
import { PropertiesModule } from './properties.module';

describe('PropertiesController', () => {
  let app: INestApplication<Server>;
  const identity: FirebaseIdentity = { uid: 'firebase-user-1' };
  const authenticatedUser: AuthenticatedUser = {
    id: 'database-user-1',
    firebaseUid: identity.uid,
    email: 'person@example.com',
    name: 'Test Person',
    avatarUrl: null,
    roles: ['user'],
    language: 'en',
    status: 'active',
    deletedAt: null,
  };
  const property = {
    id: 'property-1',
    ownerUserId: authenticatedUser.id,
    areaId: 'area-1',
    purpose: 'sale',
    type: 'house',
    title: 'Family home in Islamabad',
    description: 'A spacious family home close to local amenities.',
    pricePkr: 25_000_000,
    areaValue: 10,
    areaUnit: 'marla',
    bedrooms: 4,
    bathrooms: 3,
    furnished: false,
    amenities: ['parking'],
    address: null,
    status: 'draft',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const prisma = {
    user: {
      findUnique: jest.fn<Promise<unknown>, [Prisma.UserFindUniqueArgs]>(),
    },
    area: {
      findFirst: jest.fn<Promise<unknown>, [Prisma.AreaFindFirstArgs]>(),
    },
    property: {
      create: jest.fn<Promise<unknown>, [Prisma.PropertyCreateArgs]>(),
      findUnique: jest.fn<Promise<unknown>, [Prisma.PropertyFindUniqueArgs]>(),
      findFirst: jest.fn<Promise<unknown>, [Prisma.PropertyFindFirstArgs]>(),
      findMany: jest.fn<Promise<unknown[]>, [Prisma.PropertyFindManyArgs]>(),
      updateMany: jest.fn<
        Promise<{ count: number }>,
        [Prisma.PropertyUpdateManyArgs]
      >(),
    },
    $executeRaw: jest.fn<
      Promise<number>,
      [TemplateStringsArray, ...unknown[]]
    >(),
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        BullModule.forRoot({
          connection: { host: '127.0.0.1', port: 6379 },
        }),
        AuthModule,
        PropertiesModule,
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
    firebaseAuth.verifyIdToken.mockResolvedValue(identity);
    prisma.user.findUnique.mockResolvedValue(authenticatedUser);
    prisma.area.findFirst.mockResolvedValue({ id: 'area-1' });
    prisma.property.create.mockResolvedValue(property);
    prisma.property.findUnique.mockResolvedValue({
      ownerUserId: authenticatedUser.id,
      deletedAt: null,
    });
    prisma.property.findFirst.mockResolvedValue(property);
    prisma.property.findMany.mockResolvedValue([]);
    prisma.property.updateMany.mockResolvedValue({ count: 1 });
    prisma.$executeRaw.mockResolvedValue(1);
    prisma.$queryRaw.mockResolvedValue([{ latitude: null, longitude: null }]);
    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof prisma) => Promise<unknown>) =>
        callback(prisma),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication to access properties', async () => {
    await request(app.getHttpServer()).get('/properties/me').expect(401);
  });

  it('creates a draft owned by the authenticated user', async () => {
    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({
        purpose: 'sale',
        type: 'house',
        title: 'Family home in Islamabad',
        description: 'A spacious family home close to local amenities.',
        pricePkr: 25_000_000,
        areaValue: 10,
        areaUnit: 'marla',
        areaId: '00000000-0000-4000-8000-000000000001',
        bedrooms: 4,
        amenities: ['parking'],
      })
      .expect(201);

    const createArgs = prisma.property.create.mock.calls[0]?.[0];
    expect(createArgs?.data).toMatchObject({
      ownerUserId: authenticatedUser.id,
      status: 'draft',
    });
  });

  it('allows an incomplete draft to be saved for later completion', async () => {
    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({})
      .expect(201);

    const createArgs = prisma.property.create.mock.calls[0]?.[0];
    expect(createArgs?.data).toMatchObject({
      ownerUserId: authenticatedUser.id,
      status: 'draft',
    });
  });

  it('stores the map pin as a parameterized PostGIS point', async () => {
    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({ latitude: 33.6844, longitude: 73.0479 })
      .expect(201);

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.$executeRaw.mock.calls[0]?.slice(1)).toEqual([
      73.0479,
      33.6844,
      property.id,
    ]);
  });

  it('lets autosave clear incomplete draft fields and an optional map pin', async () => {
    await request(app.getHttpServer())
      .patch('/properties/00000000-0000-4000-8000-000000000001')
      .set('Authorization', 'Bearer valid-token')
      .send({ title: null, latitude: null, longitude: null })
      .expect(200);

    expect(prisma.property.updateMany.mock.calls[0]?.[0]?.data).toMatchObject({
      title: null,
    });
    expect(prisma.$executeRaw).toHaveBeenCalled();
  });

  it('rejects invalid fields and client-controlled ownership or status', async () => {
    const body = {
      purpose: 'sale',
      type: 'house',
      title: 'Family home in Islamabad',
      description: 'A spacious family home close to local amenities.',
      pricePkr: 25_000_000,
      areaValue: 10,
      areaUnit: 'marla',
      areaId: '00000000-0000-4000-8000-000000000001',
    };

    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({ ...body, ownerUserId: 'another-user' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({ ...body, status: 'active' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({ ...body, pricePkr: 12.5 })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/properties/00000000-0000-4000-8000-000000000001')
      .set('Authorization', 'Bearer valid-token')
      .send({ title: 12 })
      .expect(400);

    expect(prisma.property.create).not.toHaveBeenCalled();
  });

  it('requires latitude and longitude to be supplied together', async () => {
    await request(app.getHttpServer())
      .post('/properties')
      .set('Authorization', 'Bearer valid-token')
      .send({ latitude: 33.6844 })
      .expect(400);

    expect(prisma.property.create).not.toHaveBeenCalled();
  });

  it('does not expose another user property through read, update, or delete', async () => {
    prisma.property.findFirst.mockResolvedValue(null);
    prisma.property.updateMany.mockResolvedValue({ count: 0 });
    const propertyId = '00000000-0000-4000-8000-000000000001';

    await request(app.getHttpServer())
      .get(`/properties/${propertyId}`)
      .set('Authorization', 'Bearer valid-token')
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/properties/${propertyId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ title: 'Changed listing title' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/properties/${propertyId}`)
      .set('Authorization', 'Bearer valid-token')
      .expect(404);
  });

  it('rejects a cursor belonging to another user', async () => {
    prisma.property.findUnique.mockResolvedValue({
      ownerUserId: 'different-user',
      deletedAt: null,
    });

    await request(app.getHttpServer())
      .get('/properties/me?cursor=00000000-0000-4000-8000-000000000001')
      .set('Authorization', 'Bearer valid-token')
      .expect(400);

    expect(prisma.property.findMany).not.toHaveBeenCalled();
  });

  it('returns a bounded owner-scoped page with a continuation cursor', async () => {
    prisma.property.findMany.mockResolvedValue([
      { ...property, id: '00000000-0000-4000-8000-000000000001' },
      { ...property, id: '00000000-0000-4000-8000-000000000002' },
      { ...property, id: '00000000-0000-4000-8000-000000000003' },
    ]);

    const response = await request(app.getHttpServer())
      .get('/properties/me?limit=2')
      .set('Authorization', 'Bearer valid-token')
      .expect(200);
    const body = response.body as {
      items: unknown[];
      nextCursor: string | null;
    };

    expect(body.items).toHaveLength(2);
    expect(body.nextCursor).toBe('00000000-0000-4000-8000-000000000002');
    expect(prisma.property.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { ownerUserId: authenticatedUser.id, deletedAt: null },
      take: 3,
    });
  });

  it('submits a draft for review without allowing user-side activation', async () => {
    prisma.property.findFirst
      .mockResolvedValueOnce({
        status: 'draft',
        purpose: 'sale',
        type: 'house',
        title: 'Family home in Islamabad',
        description: 'A spacious family home close to local amenities.',
        pricePkr: 25_000_000,
        areaValue: 10,
        areaUnit: 'marla',
        areaId: 'area-1',
      })
      .mockResolvedValueOnce({ ...property, status: 'pending' });
    const propertyId = '00000000-0000-4000-8000-000000000001';

    await request(app.getHttpServer())
      .post(`/properties/${propertyId}/submit`)
      .set('Authorization', 'Bearer valid-token')
      .expect(200);

    const updateArgs = prisma.property.updateMany.mock.calls[0]?.[0];
    expect(updateArgs?.where).toMatchObject({
      ownerUserId: authenticatedUser.id,
    });
    expect(updateArgs?.data).toEqual({
      status: 'pending',
      moderationReason: null,
    });
  });

  it('does not submit a draft with incomplete listing details', async () => {
    prisma.property.findFirst.mockResolvedValue({ status: 'draft' });

    await request(app.getHttpServer())
      .post('/properties/00000000-0000-4000-8000-000000000001/submit')
      .set('Authorization', 'Bearer valid-token')
      .expect(400);

    expect(prisma.property.updateMany).not.toHaveBeenCalled();
  });
});
