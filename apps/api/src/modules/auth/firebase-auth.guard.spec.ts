import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserLanguage, UserStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AllowUnregisteredUser } from './auth.decorators';
import { FirebaseAuthGuard } from './firebase-auth.guard';
import { FirebaseAuthService } from './firebase-auth.service';
import type { AuthenticatedRequest } from './auth.types';

describe('FirebaseAuthGuard', () => {
  const protectedHandler = () => undefined;
  const sessionHandler = () => undefined;
  AllowUnregisteredUser()(sessionHandler);

  const identity = { uid: 'firebase-user-1' };
  const activeUser = {
    id: 'database-user-1',
    firebaseUid: identity.uid,
    email: 'person@example.com',
    name: null,
    avatarUrl: null,
    roles: [],
    language: UserLanguage.en,
    status: UserStatus.active,
    deletedAt: null,
  };
  const buildContext = (
    request: Partial<AuthenticatedRequest>,
    handler = protectedHandler,
  ) =>
    ({
      getClass: () => class {},
      getHandler: () => handler,
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  const firebaseAuth = {
    verifyIdToken: jest.fn().mockResolvedValue(identity),
  };
  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
  };
  const guard = new FirebaseAuthGuard(
    firebaseAuth as unknown as FirebaseAuthService,
    prisma as unknown as PrismaService,
    new Reflector(),
  );

  beforeEach(() => {
    jest.clearAllMocks();
    firebaseAuth.verifyIdToken.mockResolvedValue(identity);
    prisma.user.findUnique.mockResolvedValue(activeUser);
  });

  it('rejects missing bearer credentials', async () => {
    await expect(
      guard.canActivate(buildContext({ headers: {} } as AuthenticatedRequest)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(firebaseAuth.verifyIdToken).not.toHaveBeenCalled();
  });

  it('attaches the verified identity and active database user', async () => {
    const request = {
      headers: { authorization: 'Bearer valid-token' },
    } as AuthenticatedRequest;

    await expect(guard.canActivate(buildContext(request))).resolves.toBe(true);
    expect(request.firebaseIdentity).toEqual(identity);
    expect(request.databaseUser).toEqual(activeUser);
  });

  it('rejects authenticated requests without a database account', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const request = {
      headers: { authorization: 'Bearer valid-token' },
    } as AuthenticatedRequest;

    await expect(
      guard.canActivate(buildContext(request)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it.each([
    ['suspended', { ...activeUser, status: UserStatus.suspended }],
    ['soft-deleted', { ...activeUser, deletedAt: new Date() }],
  ])('rejects %s accounts', async (_label, user) => {
    prisma.user.findUnique.mockResolvedValue(user);
    const request = {
      headers: { authorization: 'Bearer valid-token' },
    } as AuthenticatedRequest;

    await expect(
      guard.canActivate(buildContext(request)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an authenticated new user through session bootstrap only', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const request = {
      headers: { authorization: 'Bearer valid-token' },
    } as AuthenticatedRequest;

    await expect(
      guard.canActivate(buildContext(request, sessionHandler)),
    ).resolves.toBe(true);
    expect(request.firebaseIdentity).toEqual(identity);
    expect(request.databaseUser).toBeUndefined();
  });
});
