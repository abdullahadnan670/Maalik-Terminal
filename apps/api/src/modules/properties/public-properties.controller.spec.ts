import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthService } from '../auth/firebase-auth.service';
import { S3StorageService } from '../storage/storage.service';
import { PublicPropertiesController } from './public-properties.controller';
import { PublicPropertiesService } from './public-properties.service';

describe('PublicPropertiesController', () => {
  let app: INestApplication<Server>;
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const propertyId = '00000000-0000-4000-8000-000000000001';
  const property = {
    id: propertyId,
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
    amenities: ['parking'],
    verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    area: { name: 'F-6', city: 'Islamabad' },
    owner: {
      name: 'Listing Owner',
      avatarUrl: null,
      agentProfile: null,
    },
    media: [
      {
        id: 'media-1',
        storageKey: 'properties/property-1/media/cover.webp',
        width: 1200,
        height: 800,
        order: 0,
      },
    ],
  };
  const prisma = {
    property: {
      findFirst: jest.fn<Promise<unknown>, [Prisma.PropertyFindFirstArgs]>(),
      findMany: jest.fn<Promise<unknown[]>, [Prisma.PropertyFindManyArgs]>(),
    },
    $queryRaw: jest.fn(),
  };
  const storage = {
    getPrivateObjectUrl: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
      ],
      controllers: [PublicPropertiesController],
      providers: [
        PublicPropertiesService,
        { provide: S3StorageService, useValue: storage },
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
    prisma.property.findFirst.mockResolvedValue(property);
    prisma.property.findMany.mockResolvedValue([
      { id: propertyId, updatedAt: property.updatedAt },
    ]);
    prisma.$queryRaw.mockResolvedValue([
      { latitude: 33.7316, longitude: 73.0769 },
    ]);
    storage.getPrivateObjectUrl.mockResolvedValue(
      'https://storage/signed-image',
    );
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('serves published detail data without authentication or private contact data', async () => {
    const response = await request(app.getHttpServer())
      .get(`/properties/public/${propertyId}`)
      .expect(200);
    const body = response.body as {
      title: string;
      phone?: string;
      owner: { phone?: string };
      media: Array<{ url: string | null }>;
      latitude: number;
      longitude: number;
    };

    expect(body.title).toBe('Family home');
    expect(body).not.toHaveProperty('phone');
    expect(body.owner).not.toHaveProperty('phone');
    expect(body.media[0]?.url).toBe('https://storage/signed-image');
    expect(body).toMatchObject({ latitude: 33.7316, longitude: 73.0769 });
    expect(firebaseAuth.verifyIdToken).not.toHaveBeenCalled();
  });

  it('returns only active published properties in its bounded sitemap page', async () => {
    const result = await request(app.getHttpServer())
      .get('/properties/public/sitemap?limit=1')
      .expect(200);
    const body = result.body as { items: unknown[] };

    expect(body.items).toHaveLength(1);
    expect(prisma.property.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { status: 'active', deletedAt: null },
      take: 2,
    });
  });

  it('reveals owner phone only through the dedicated public contact action', async () => {
    prisma.property.findFirst.mockResolvedValue({
      owner: { phone: '+923001234567' },
    });
    const result = await request(app.getHttpServer())
      .post(`/properties/public/${propertyId}/contact`)
      .expect(200);

    expect(result.body).toEqual({ phone: '+923001234567' });
    expect(prisma.property.findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: { id: propertyId, status: 'active', deletedAt: null },
      select: { owner: { select: { phone: true } } },
    });
  });
});
