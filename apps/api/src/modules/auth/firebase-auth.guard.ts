import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ALLOW_UNREGISTERED_USER_KEY, IS_PUBLIC_KEY } from './auth.decorators';
import { FirebaseAuthService } from './firebase-auth.service';
import type { AuthenticatedRequest } from './auth.types';

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    private readonly firebaseAuth: FirebaseAuthService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const controller = context.getClass();
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        handler,
        controller,
      ])
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

    if (!token) {
      throw new UnauthorizedException('A Firebase bearer token is required');
    }

    const identity = await this.firebaseAuth.verifyIdToken(token);
    const user = await this.prisma.user.findUnique({
      where: { firebaseUid: identity.uid },
      select: {
        id: true,
        firebaseUid: true,
        email: true,
        name: true,
        avatarUrl: true,
        roles: true,
        language: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!user) {
      const allowUnregistered = this.reflector.getAllAndOverride<boolean>(
        ALLOW_UNREGISTERED_USER_KEY,
        [handler, controller],
      );
      if (!allowUnregistered) {
        throw new ForbiddenException('An active account is required');
      }
    } else if (user.status !== UserStatus.active || user.deletedAt) {
      throw new ForbiddenException('This account cannot access the resource');
    } else {
      request.databaseUser = user;
    }

    request.firebaseIdentity = identity;
    return true;
  }
}
