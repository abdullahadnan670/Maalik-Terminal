import dotenv from 'dotenv';

dotenv.config({ path: '../../.env', override: true });

import { PrismaClient, UserRole, UserStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  await prisma.user.upsert({
    where: { firebaseUid: 'seed-admin' },
    update: {
      name: 'Maalik Admin',
      roles: [UserRole.admin, UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-admin',
      name: 'Maalik Admin',
      email: 'admin@example.invalid',
      roles: [UserRole.admin, UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });

  await prisma.user.upsert({
    where: { firebaseUid: 'seed-demo-user' },
    update: {
      name: 'Demo User',
      roles: [UserRole.user],
      status: UserStatus.active,
    },
    create: {
      firebaseUid: 'seed-demo-user',
      name: 'Demo User',
      phone: '+923000000000',
      roles: [UserRole.user],
      language: 'en',
      status: UserStatus.active,
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
