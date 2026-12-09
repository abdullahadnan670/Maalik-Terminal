import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserLanguage, UserRole, UserStatus } from '@prisma/client';
import type { AuthenticatedRequest } from './auth.types';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const protectedHandler = () => undefined;
  Roles(UserRole.admin)(protectedHandler);
  const activeUser = (roles: UserRole[]) => ({
    id: 'database-user-1',
    firebaseUid: 'firebase-user-1',
    email: 'person@example.com',
    name: null,
    avatarUrl: null,
    roles,
    language: UserLanguage.en,
    status: UserStatus.active,
    deletedAt: null,
  });

  const buildContext = (request: Partial<AuthenticatedRequest>) =>
    ({
      getClass: () => class {},
      getHandler: () => protectedHandler,
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  it('allows an active user with a required database role', () => {
    const guard = new RolesGuard(new Reflector());
    const context = buildContext({
      firebaseIdentity: { uid: 'firebase-admin-1' },
      databaseUser: activeUser([UserRole.admin]),
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects users without the required database role', () => {
    const guard = new RolesGuard(new Reflector());
    const context = buildContext({
      firebaseIdentity: { uid: 'firebase-user-1' },
      databaseUser: activeUser([UserRole.user]),
    });

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows any matching role from a multi-role account', () => {
    const handler = () => undefined;
    Roles(UserRole.admin, UserRole.moderator)(handler);
    const guard = new RolesGuard(new Reflector());
    const context = {
      getClass: () => class {},
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({
          firebaseIdentity: { uid: 'firebase-user-1' },
          databaseUser: activeUser([UserRole.user, UserRole.moderator]),
        }),
      }),
    } as unknown as ExecutionContext;

    expect(guard.canActivate(context)).toBe(true);
  });
});
