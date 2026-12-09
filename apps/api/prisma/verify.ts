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
  const areas = await prisma.area.findMany({
    select: {
      name: true,
      slug: true,
      type: true,
      city: true,
    },
    orderBy: { name: 'asc' },
  });

  console.log(
    JSON.stringify({
      postgis: extension.some((row) => row.name === 'postgis'),
      userCount: users.length,
      users,
      areaCount: areas.length,
      areas,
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
