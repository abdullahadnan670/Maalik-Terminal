import { Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { AuthenticatedUser, FirebaseIdentity } from './auth.types';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async createSession(
    identity: FirebaseIdentity,
    existingUser?: AuthenticatedUser,
  ) {
    return this.prisma.user.upsert({
      where: { firebaseUid: identity.uid },
      create: {
        firebaseUid: identity.uid,
        email: identity.email ?? null,
        name: identity.name ?? null,
        avatarUrl: identity.picture ?? null,
        roles: [UserRole.user],
      },
      update: {
        email: identity.email ?? undefined,
        name: existingUser?.name ?? identity.name ?? undefined,
        avatarUrl: existingUser?.avatarUrl ?? identity.picture ?? undefined,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        roles: true,
        language: true,
      },
    });
  }
}
