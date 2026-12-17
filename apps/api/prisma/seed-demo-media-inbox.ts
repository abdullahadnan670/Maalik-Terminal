import dotenv from 'dotenv';

dotenv.config({ path: '../../.env', override: true });

import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { PrismaClient, PropertyMediaStatus } from '@prisma/client';
import sharp from 'sharp';

const prisma = new PrismaClient();

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
  },
});

const bucket = process.env.S3_BUCKET_PRIVATE ?? 'maalik-private';

async function ensureBucket() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  }
}

function buildPropertySvg(
  title: string,
  badge: string,
  accentA: string,
  accentB: string,
  kind: 'house' | 'flat' | 'plot' | 'commercial',
): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const illustration =
    kind === 'house'
      ? `
        <rect x="260" y="340" width="680" height="300" rx="14" fill="#ffffff" fill-opacity="0.95"/>
        <polygon points="220,350 600,170 980,350" fill="#1e293b"/>
        <rect x="330" y="420" width="130" height="120" rx="8" fill="#dbeafe" stroke="#1e293b" stroke-width="6"/>
        <rect x="740" y="420" width="130" height="120" rx="8" fill="#dbeafe" stroke="#1e293b" stroke-width="6"/>
        <rect x="540" y="450" width="120" height="190" rx="8" fill="#b45309"/>
        <circle cx="635" cy="545" r="8" fill="#fde68a"/>
        <rect x="140" y="640" width="920" height="40" rx="10" fill="#15803d"/>
      `
      : kind === 'flat'
        ? `
        <rect x="360" y="180" width="480" height="460" rx="16" fill="#ffffff" fill-opacity="0.96"/>
        <rect x="410" y="230" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="555" y="230" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="700" y="230" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="410" y="345" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="555" y="345" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="700" y="345" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="410" y="460" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="700" y="460" width="90" height="80" rx="6" fill="#bfdbfe"/>
        <rect x="555" y="500" width="90" height="140" rx="6" fill="#1e293b"/>
        <rect x="140" y="640" width="920" height="40" rx="10" fill="#0f766e"/>
      `
        : kind === 'plot'
          ? `
        <polygon points="180,620 340,360 860,360 1020,620" fill="#22c55e" stroke="#ffffff" stroke-width="8"/>
        <line x1="600" y1="360" x2="600" y2="620" stroke="#ffffff" stroke-width="5" stroke-dasharray="14 10"/>
        <line x1="260" y1="490" x2="940" y2="490" stroke="#ffffff" stroke-width="5" stroke-dasharray="14 10"/>
        <circle cx="900" cy="210" r="56" fill="#fde047"/>
      `
          : `
        <rect x="260" y="220" width="680" height="420" rx="14" fill="#ffffff" fill-opacity="0.95"/>
        <rect x="300" y="265" width="600" height="85" rx="8" fill="#93c5fd"/>
        <rect x="300" y="380" width="600" height="85" rx="8" fill="#93c5fd"/>
        <rect x="520" y="500" width="160" height="140" rx="8" fill="#1e293b"/>
        <rect x="140" y="640" width="920" height="40" rx="10" fill="#334155"/>
      `;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${accentA}"/>
        <stop offset="100%" stop-color="${accentB}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="800" fill="url(#bg)"/>
    ${illustration}
    <rect x="48" y="42" width="220" height="48" rx="24" fill="#0f172a" fill-opacity="0.82"/>
    <text x="158" y="74" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#ffffff" text-anchor="middle">${badge}</text>
    <rect x="48" y="704" width="1104" height="64" rx="14" fill="#0f172a" fill-opacity="0.78"/>
    <text x="76" y="744" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="#ffffff">${safeTitle}</text>
  </svg>`;
}

async function main() {
  await ensureBucket();

  const palettes: Record<string, [string, string]> = {
    house: ['#1d4ed8', '#60a5fa'],
    flat: ['#0f766e', '#5eead4'],
    plot: ['#15803d', '#86efac'],
    commercial: ['#334155', '#94a3b8'],
  };

  const properties = await prisma.property.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      title: true,
      purpose: true,
      type: true,
      media: { select: { id: true } },
    },
  });

  for (const prop of properties) {
    if (prop.media.length > 0) continue;
    const kind = prop.type ?? 'house';
    const [accentA, accentB] = palettes[kind] ?? ['#1d4ed8', '#60a5fa'];
    const badge = prop.purpose === 'rent' ? 'FOR RENT' : 'FOR SALE';
    const svg = buildPropertySvg(
      prop.title ?? 'Islamabad Property',
      badge,
      accentA,
      accentB,
      kind,
    );
    const webpBuffer = await sharp(Buffer.from(svg))
      .webp({ quality: 86 })
      .toBuffer();

    const storageKey = `properties/${prop.id}/media/demo-cover.webp`;
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: webpBuffer,
        ContentType: 'image/webp',
        CacheControl: 'private, max-age=3600',
      }),
    );

    await prisma.propertyMedia.create({
      data: {
        propertyId: prop.id,
        storageKey,
        contentType: 'image/webp',
        sizeBytes: webpBuffer.length,
        status: PropertyMediaStatus.ready,
        order: 0,
        width: 1200,
        height: 800,
      },
    });
  }

  // Seed realistic inbox conversations for the signed-in user (Abdullah Adnan)
  const signedInUser = await prisma.user.findUnique({
    where: { id: 'de0c2ea4-4a5b-40cb-bcdf-b525870d460b' },
    select: { id: true },
  });
  const agentUser = await prisma.user.findUnique({
    where: { firebaseUid: 'seed-agent-verified' },
    select: { id: true },
  });

  if (signedInUser && agentUser) {
    const inboxSeeds = [
      {
        propertyId: '11111111-1111-4111-8111-111111111101',
        messages: [
          {
            senderUserId: signedInUser.id,
            body: 'Assalam o Alaikum, is the 10 Marla corner house in F-11/2 still available for a visit?',
          },
          {
            senderUserId: agentUser.id,
            body: 'Wa Alaikum Assalam Abdullah! Yes, it is available. We can arrange a visit tomorrow at 4 PM.',
          },
        ],
      },
      {
        propertyId: '11111111-1111-4111-8111-111111111102',
        messages: [
          {
            senderUserId: signedInUser.id,
            body: 'Hi, is the rent for the F-6/3 upper portion negotiable for a 2-year lease?',
          },
          {
            senderUserId: agentUser.id,
            body: 'Yes, for a 2-year family contract the owner can offer PKR 300,000/month. Let me know if you want to inspect it.',
          },
        ],
      },
      {
        propertyId: '11111111-1111-4111-8111-111111111103',
        messages: [
          {
            senderUserId: signedInUser.id,
            body: 'Does the E-11/2 furnished apartment include covered parking and backup generator?',
          },
          {
            senderUserId: agentUser.id,
            body: 'Yes! One dedicated basement parking slot and 24/7 generator backup are both included.',
          },
        ],
      },
    ];

    for (const seed of inboxSeeds) {
      const existing = await prisma.conversation.findUnique({
        where: {
          propertyId_buyerUserId: {
            propertyId: seed.propertyId,
            buyerUserId: signedInUser.id,
          },
        },
      });
      if (!existing) {
        await prisma.conversation.create({
          data: {
            propertyId: seed.propertyId,
            buyerUserId: signedInUser.id,
            sellerUserId: agentUser.id,
            lastMessageAt: new Date(),
            messages: { create: seed.messages },
          },
        });
      }
    }
  }

  console.log(
    `Seeded photos for ${properties.length} properties and inbox conversations.`,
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
