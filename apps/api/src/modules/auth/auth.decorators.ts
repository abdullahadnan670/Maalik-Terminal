import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const ALLOW_UNREGISTERED_USER_KEY = 'allowUnregisteredUser';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const AllowUnregisteredUser = () =>
  SetMetadata(ALLOW_UNREGISTERED_USER_KEY, true);
