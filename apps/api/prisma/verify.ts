import dotenv from 'dotenv';

dotenv.config({ path: '../../.env', override: true });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const extension = await prisma.$queryRaw<{ name: string }[]>`
    SELECT extname AS name
    FROM pg_extension
    WHERE extname = 'postgis'
  `;
  const users = await prisma.user.findMany({
    select: {
      firebaseUid: true,
      name: true,
      roles: true,
    },
    orderBy: { firebaseUid: 'asc' },
  });

  console.log(
    JSON.stringify({
      postgis: extension.some((row) => row.name === 'postgis'),
      userCount: users.length,
      users,
    }),
  );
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
