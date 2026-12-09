import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from './auth.module';
import type { FirebaseIdentity } from './auth.types';
import { FirebaseAuthService } from './firebase-auth.service';

describe('AuthController', () => {
  let app: INestApplication<Server>;
  const identity: FirebaseIdentity = {
    uid: 'firebase-user-1',
    email: 'person@example.com',
    name: 'Test Person',
    picture: 'https://example.com/avatar.png',
  };
  const sessionUser = {
    id: 'database-user-1',
    email: identity.email,
    name: identity.name,
    avatarUrl: identity.picture,
    roles: ['user'],
    language: 'en',
  };
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const prisma = {
    user: {
      findUnique: jest.fn(),
      upsert: jest.fn<Promise<typeof sessionUser>, [Prisma.UserUpsertArgs]>(),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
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
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.upsert.mockResolvedValue(sessionUser);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a Firebase bearer token', async () => {
    await request(app.getHttpServer()).post('/auth/session').expect(401);
    expect(firebaseAuth.verifyIdToken).not.toHaveBeenCalled();
  });

  it('rejects invalid Firebase ID tokens', async () => {
    firebaseAuth.verifyIdToken.mockRejectedValue(
      new UnauthorizedException('Invalid token'),
    );

    await request(app.getHttpServer())
      .post('/auth/session')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it('rejects client-supplied session fields such as roles', async () => {
    await request(app.getHttpServer())
      .post('/auth/session')
      .set('Authorization', 'Bearer valid-token')
      .send({ roles: ['admin'], firebaseUid: 'attacker-chosen' })
      .expect(400);

    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it('creates a database session from verified Firebase identity', async () => {
    await request(app.getHttpServer())
      .post('/auth/session')
      .set('Authorization', 'Bearer valid-token')
      .expect(200)
      .expect(sessionUser);

    const upsertArgs = prisma.user.upsert.mock.calls[0]?.[0];
    expect(upsertArgs?.where.firebaseUid).toBe(identity.uid);
    expect(upsertArgs?.create.roles).toEqual(['user']);
  });

  it('preserves an existing user-edited profile during sign-in', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'database-user-1',
      firebaseUid: identity.uid,
      email: identity.email,
      name: 'Custom profile name',
      avatarUrl: 'https://example.com/custom-avatar.png',
      roles: ['user'],
      language: 'en',
      status: 'active',
      deletedAt: null,
    });

    await request(app.getHttpServer())
      .post('/auth/session')
      .set('Authorization', 'Bearer valid-token')
      .expect(200);

    const upsertArgs = prisma.user.upsert.mock.calls[0]?.[0];
    expect(upsertArgs?.update).toEqual({
      email: identity.email,
      name: 'Custom profile name',
      avatarUrl: 'https://example.com/custom-avatar.png',
    });
  });

  it('fills missing profile fields from the verified identity', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'database-user-1',
      firebaseUid: identity.uid,
      email: identity.email,
      name: null,
      avatarUrl: null,
      roles: ['user'],
      language: 'en',
      status: 'active',
      deletedAt: null,
    });

    await request(app.getHttpServer())
      .post('/auth/session')
      .set('Authorization', 'Bearer valid-token')
      .expect(200);

    const upsertArgs = prisma.user.upsert.mock.calls[0]?.[0];
    expect(upsertArgs?.update).toEqual({
      email: identity.email,
      name: identity.name,
      avatarUrl: identity.picture,
    });
  });

  it('does not recreate a suspended account session', async () => {
    prisma.user.findUnique.mockResolvedValue({
      status: 'suspended',
      deletedAt: null,
    });

    await request(app.getHttpServer())
      .post('/auth/session')
      .set('Authorization', 'Bearer valid-token')
      .expect(403);

    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });
});
