import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthService } from '../auth/firebase-auth.service';
import type { AuthenticatedUser, FirebaseIdentity } from '../auth/auth.types';
import { S3StorageService } from '../storage/storage.service';
import { UsersModule } from './users.module';

describe('UsersController', () => {
  let app: INestApplication<Server>;
  let png: Buffer;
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
  const profile = {
    id: authenticatedUser.id,
    email: authenticatedUser.email,
    name: authenticatedUser.name,
    phone: null,
    avatarUrl: null,
    avatarKey: null,
    language: 'en',
    deletionRequestedAt: null,
  };
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const prisma = {
    user: {
      findUnique: jest.fn<Promise<unknown>, [Prisma.UserFindUniqueArgs]>(),
      update: jest.fn<Promise<unknown>, [Prisma.UserUpdateArgs]>(),
      updateMany: jest.fn<
        Promise<{ count: number }>,
        [Prisma.UserUpdateManyArgs]
      >(),
    },
  };
  const storage = {
    putPrivateObject: jest.fn<Promise<void>, [string, Buffer, string]>(),
    getPrivateObjectUrl: jest.fn<Promise<string>, [string]>(),
    deletePrivateObject: jest.fn<Promise<void>, [string]>(),
  };

  beforeAll(async () => {
    png = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: { r: 12, g: 34, b: 56 },
      },
    })
      .png()
      .toBuffer();

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        UsersModule,
      ],
    })
      .overrideProvider(FirebaseAuthService)
      .useValue(firebaseAuth)
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(S3StorageService)
      .useValue(storage)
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
    prisma.user.findUnique.mockImplementation((args) => {
      if ('firebaseUid' in args.where)
        return Promise.resolve(authenticatedUser);
      if (args.select && 'deletionRequestedAt' in args.select) {
        return Promise.resolve({ deletionRequestedAt: null });
      }
      return Promise.resolve(profile);
    });
    prisma.user.update.mockImplementation((args) =>
      Promise.resolve({ ...profile, ...args.data }),
    );
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    storage.getPrivateObjectUrl.mockResolvedValue(
      'https://storage.example/avatar.webp?signature=test',
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication to access the current profile', async () => {
    await request(app.getHttpServer()).get('/users/me').expect(401);
  });

  it('updates only the authenticated user and rejects client-supplied IDs', async () => {
    await request(app.getHttpServer())
      .patch('/users/me')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated name', language: 'ur' })
      .expect(200);

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: authenticatedUser.id },
        data: { name: 'Updated name', language: 'ur' },
      }),
    );

    await request(app.getHttpServer())
      .patch('/users/me')
      .set('Authorization', 'Bearer valid-token')
      .send({ id: 'another-user', name: 'Not allowed' })
      .expect(400);
  });

  it('accepts a real image regardless of its declared MIME type and stores re-encoded WebP', async () => {
    const response = await request(app.getHttpServer())
      .post('/users/me/avatar')
      .set('Authorization', 'Bearer valid-token')
      .attach('file', png, {
        filename: 'avatar.txt',
        contentType: 'text/plain',
      });
    const responseBody = response.body as { avatarUrl: string };
    expect(response.status).toBe(200);
    expect(responseBody.avatarUrl).toContain('storage.example/avatar.webp');

    expect(storage.putPrivateObject).toHaveBeenCalledWith(
      expect.stringMatching(/^avatars\/database-user-1\/[0-9a-f-]+\.webp$/),
      expect.any(Buffer),
      'image/webp',
    );
    const storedImage = storage.putPrivateObject.mock.calls[0]?.[1];
    await expect(sharp(storedImage).metadata()).resolves.toMatchObject({
      format: 'webp',
      width: 1,
      height: 1,
    });
  });

  it('rejects non-image content without storing it', async () => {
    await request(app.getHttpServer())
      .post('/users/me/avatar')
      .set('Authorization', 'Bearer valid-token')
      .attach('file', Buffer.from('<svg></svg>'), {
        filename: 'avatar.svg',
        contentType: 'image/svg+xml',
      })
      .expect(400);

    expect(storage.putPrivateObject).not.toHaveBeenCalled();
  });

  it('rejects avatar files larger than 10 MB', async () => {
    await request(app.getHttpServer())
      .post('/users/me/avatar')
      .set('Authorization', 'Bearer valid-token')
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(413);

    expect(storage.putPrivateObject).not.toHaveBeenCalled();
  });

  it('records an account deletion request without accepting another user ID', async () => {
    await request(app.getHttpServer())
      .post('/users/me/deletion-request')
      .set('Authorization', 'Bearer valid-token')
      .expect(200);

    const args = prisma.user.updateMany.mock.calls[0]?.[0];
    expect(args?.where).toEqual({
      id: authenticatedUser.id,
      deletionRequestedAt: null,
    });
    expect(args?.data.deletionRequestedAt).toBeInstanceOf(Date);
  });
});
