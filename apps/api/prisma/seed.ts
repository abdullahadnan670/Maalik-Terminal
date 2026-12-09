import dotenv from 'dotenv';

dotenv.config({ path: '../../.env', override: true });

import { AreaType, PrismaClient, UserRole, UserStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const areas = [
    {
      name: 'F-6',
      slug: 'f-6',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0769,
      latitude: 33.7316,
    },
    {
      name: 'F-7',
      slug: 'f-7',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0641,
      latitude: 33.7207,
    },
    {
      name: 'F-8',
      slug: 'f-8',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0475,
      latitude: 33.7142,
    },
    {
      name: 'F-10',
      slug: 'f-10',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0124,
      latitude: 33.6999,
    },
    {
      name: 'F-11',
      slug: 'f-11',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9858,
      latitude: 33.6844,
    },
    {
      name: 'G-10',
      slug: 'g-10',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 73.0147,
      latitude: 33.6798,
    },
    {
      name: 'G-11',
      slug: 'g-11',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9907,
      latitude: 33.6711,
    },
    {
      name: 'G-13',
      slug: 'g-13',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9544,
      latitude: 33.6428,
    },
    {
      name: 'E-11',
      slug: 'e-11',
      type: AreaType.sector,
      city: 'Islamabad',
      longitude: 72.9797,
      latitude: 33.7027,
    },
    {
      name: 'DHA',
      slug: 'dha',
      type: AreaType.society,
      city: 'Islamabad',
      longitude: 73.0431,
      latitude: 33.5479,
    },
    {
      name: 'Bahria Town',
      slug: 'bahria-town',
      type: AreaType.society,
      city: 'Rawalpindi',
      longitude: 73.1278,
      latitude: 33.4911,
    },
  ];

  for (const area of areas) {
    await prisma.area.upsert({
      where: { slug: area.slug },
      update: {
        name: area.name,
        type: area.type,
        city: area.city,
        active: true,
      },
      create: {
        name: area.name,
        slug: area.slug,
        type: area.type,
        city: area.city,
        active: true,
      },
    });

    await prisma.$executeRaw`
      UPDATE "Area"
      SET "location" = ST_SetSRID(ST_MakePoint(${area.longitude}, ${area.latitude}), 4326)
      WHERE "slug" = ${area.slug}
    `;
  }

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
