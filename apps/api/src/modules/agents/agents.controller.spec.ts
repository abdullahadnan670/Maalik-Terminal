import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import type { AuthenticatedUser, FirebaseIdentity } from '../auth/auth.types';
import { FirebaseAuthService } from '../auth/firebase-auth.service';
import { AgentsModule } from './agents.module';

describe('AgentsController', () => {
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
  const application = {
    id: 'agent-profile-1',
    agencyName: 'North Homes',
    bio: 'Local property specialist',
    areasServed: ['F-6'],
    verificationStatus: 'pending',
    verifiedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const firebaseAuth = { verifyIdToken: jest.fn() };
  const prisma = {
    user: {
      findUnique: jest.fn<Promise<unknown>, [Prisma.UserFindUniqueArgs]>(),
    },
    agentProfile: {
      findUnique: jest.fn<
        Promise<unknown>,
        [Prisma.AgentProfileFindUniqueArgs]
      >(),
      upsert: jest.fn<Promise<unknown>, [Prisma.AgentProfileUpsertArgs]>(),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        AgentsModule,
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
    prisma.agentProfile.findUnique.mockResolvedValue(null);
    prisma.agentProfile.upsert.mockResolvedValue(application);
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication to access the onboarding flow', async () => {
    await request(app.getHttpServer()).get('/agents/me').expect(401);
  });

  it('creates a pending profile for the authenticated user without elevating their role', async () => {
    const response = await request(app.getHttpServer())
      .post('/agents/apply')
      .set('Authorization', 'Bearer valid-token')
      .send({
        agencyName: 'North Homes',
        bio: 'Local property specialist',
        areasServed: ['F-6'],
      })
      .expect(201);
    const responseBody = response.body as { verificationStatus: string };
    expect(responseBody.verificationStatus).toBe('pending');

    const upsertArgs = prisma.agentProfile.upsert.mock.calls[0]?.[0];
    expect(upsertArgs?.where).toEqual({ userId: authenticatedUser.id });
    expect(upsertArgs?.create).toMatchObject({
      userId: authenticatedUser.id,
      verificationStatus: 'pending',
      areasServed: ['F-6'],
    });
  });

  it('rejects client-supplied user IDs and invalid area entries', async () => {
    await request(app.getHttpServer())
      .post('/agents/apply')
      .set('Authorization', 'Bearer valid-token')
      .send({
        userId: 'another-user',
        areasServed: ['F-6'],
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/agents/apply')
      .set('Authorization', 'Bearer valid-token')
      .send({ areasServed: ['  '] })
      .expect(400);

    expect(prisma.agentProfile.upsert).not.toHaveBeenCalled();
  });

  it('prevents a verified agent profile from being reset through onboarding', async () => {
    prisma.agentProfile.findUnique.mockResolvedValue({
      verificationStatus: 'verified',
    });

    await request(app.getHttpServer())
      .post('/agents/apply')
      .set('Authorization', 'Bearer valid-token')
      .send({ areasServed: ['F-6'] })
      .expect(409);

    expect(prisma.agentProfile.upsert).not.toHaveBeenCalled();
  });
});
