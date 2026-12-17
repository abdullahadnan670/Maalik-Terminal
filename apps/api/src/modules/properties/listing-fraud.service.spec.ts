import { ListingFlagType } from '@prisma/client';
import sharp from 'sharp';
import type { PrismaService } from '../../database/prisma.service';
import {
  computeImageDHash,
  computeTextSimilarity,
  hammingDistance,
  ListingFraudService,
  normalizePhoneTail,
} from './listing-fraud.service';

describe('ListingFraudService', () => {
  it('computes identical dHash for visually identical images', async () => {
    const imgA = await sharp({
      create: {
        width: 64,
        height: 64,
        channels: 3,
        background: { r: 20, g: 80, b: 180 },
      },
    })
      .png()
      .toBuffer();
    const imgB = await sharp(imgA).webp({ quality: 80 }).toBuffer();

    const hashA = await computeImageDHash(imgA);
    const hashB = await computeImageDHash(imgB);
    expect(hashA).toHaveLength(16);
    expect(hammingDistance(hashA, hashB)).toBeLessThanOrEqual(2);
  });

  it('detects high text similarity and normalizes Pakistan phone tails', () => {
    const score = computeTextSimilarity(
      '10 Marla Modern Corner House in F-11/2 Islamabad with solar backup',
      '10 Marla Modern Corner House in F-11/2 Islamabad with solar backup system',
    );
    expect(score).toBeGreaterThanOrEqual(0.72);
    expect(normalizePhoneTail('+92 300 1234567')).toBe('3001234567');
    expect(normalizePhoneTail('0300-1234567')).toBe('3001234567');
  });

  it('flags duplicate image, similar text, and same-contact multi-account listings', async () => {
    const prisma = {
      property: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'prop-new',
          ownerUserId: 'user-1',
          areaId: 'area-1',
          purpose: 'sale',
          type: 'house',
          title: '10 Marla Modern House F-11',
          description: 'Brand new solid construction house with solar backup',
          owner: { id: 'user-1', phone: '+923001234567' },
          media: [{ id: 'm1', imageHash: '0123456789abcdef' }],
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'prop-old',
            title: '10 Marla Modern House F-11',
            description: 'Brand new solid construction house with solar backup',
          },
        ]),
      },
      propertyMedia: {
        findMany: jest.fn().mockResolvedValue([
          {
            propertyId: 'prop-old',
            imageHash: '0123456789abcdef',
          },
        ]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: 'user-2' }]),
      },
      listingFlag: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 3 }),
      },
    };

    const service = new ListingFraudService(prisma as unknown as PrismaService);
    const flags = await service.scanProperty('prop-new');

    const types = flags.map((f) => f.type);
    expect(types).toContain(ListingFlagType.duplicate_image);
    expect(types).toContain(ListingFlagType.similar_text);
    expect(types).toContain(ListingFlagType.multi_account_contact);
    expect(prisma.listingFlag.createMany).toHaveBeenCalledTimes(1);
  });
});
