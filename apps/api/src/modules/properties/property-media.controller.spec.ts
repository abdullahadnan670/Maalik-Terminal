import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import type { AuthenticatedUser, FirebaseIdentity } from '../auth/auth.types';
import { FirebaseAuthService } from '../auth/firebase-auth.service';
import { PropertyMediaController } from './property-media.controller';
import { PropertyMediaService } from './property-media.service';

describe('PropertyMediaController', () => {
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
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
  };
  const mediaService = {
    createUpload: jest.fn(),
    completeUpload: jest.fn(),
    delete: jest.fn(),
    list: jest.fn(),
    reorder: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
      ],
      controllers: [PropertyMediaController],
      providers: [{ provide: PropertyMediaService, useValue: mediaService }],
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
    mediaService.createUpload.mockResolvedValue({
      mediaId: '00000000-0000-4000-8000-000000000001',
      uploadUrl: 'https://storage.example/upload',
      expiresInSeconds: 300,
      headers: { 'Content-Type': 'image/jpeg' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication before accepting media upload requests', async () => {
    await request(app.getHttpServer())
      .post('/properties/00000000-0000-4000-8000-000000000001/media')
      .send({ contentType: 'image/jpeg', sizeBytes: 100, order: 0 })
      .expect(401);
  });

  it('rejects oversized and non-image uploads before creating upload URLs', async () => {
    const endpoint = '/properties/00000000-0000-4000-8000-000000000001/media';

    await request(app.getHttpServer())
      .post(endpoint)
      .set('Authorization', 'Bearer valid-token')
      .send({
        contentType: 'image/jpeg',
        sizeBytes: 10 * 1024 * 1024 + 1,
        order: 0,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post(endpoint)
      .set('Authorization', 'Bearer valid-token')
      .send({ contentType: 'application/pdf', sizeBytes: 100, order: 0 })
      .expect(400);

    expect(mediaService.createUpload).not.toHaveBeenCalled();
  });

  it('creates an upload URL for the authenticated user and selected property', async () => {
    await request(app.getHttpServer())
      .post('/properties/00000000-0000-4000-8000-000000000001/media')
      .set('Authorization', 'Bearer valid-token')
      .send({ contentType: 'image/png', sizeBytes: 1024, order: 2 })
      .expect(201);

    expect(mediaService.createUpload).toHaveBeenCalledWith(
      authenticatedUser.id,
      '00000000-0000-4000-8000-000000000001',
      { contentType: 'image/png', sizeBytes: 1024, order: 2 },
    );
  });
});
