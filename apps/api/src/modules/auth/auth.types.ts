import type { Request } from 'express';
import type { User } from '@prisma/client';

export type AuthenticatedUser = Pick<
  User,
  | 'id'
  | 'firebaseUid'
  | 'email'
  | 'name'
  | 'avatarUrl'
  | 'roles'
  | 'language'
  | 'status'
  | 'deletedAt'
>;

export type FirebaseIdentity = {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
};

export type AuthenticatedRequest = Request & {
  firebaseIdentity?: FirebaseIdentity;
  databaseUser?: AuthenticatedUser;
};
