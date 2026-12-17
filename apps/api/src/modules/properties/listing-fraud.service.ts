import { Injectable } from '@nestjs/common';
import {
  ListingFlagType,
  PropertyMediaStatus,
  PropertyStatus,
  UserStatus,
} from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../database/prisma.service';

const MAX_DHASH_DISTANCE = 6;
const MIN_TEXT_SIMILARITY = 0.72;

export async function computeImageDHash(imageBuffer: Buffer): Promise<string> {
  const { data } = await sharp(imageBuffer)
    .grayscale()
    .resize(9, 8, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = 0n;
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const left = data[row * 9 + col] ?? 0;
      const right = data[row * 9 + col + 1] ?? 0;
      bits = (bits << 1n) | (left > right ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, '0');
}

export function hammingDistance(hashA: string, hashB: string): number {
  if (hashA.length !== 16 || hashB.length !== 16) return 64;
  let xor = BigInt(`0x${hashA}`) ^ BigInt(`0x${hashB}`);
  let count = 0;
  while (xor > 0n) {
    count += Number(xor & 1n);
    xor >>= 1n;
  }
  return count;
}

export function tokenizeText(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF\s]+/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length >= 3),
  );
}

export function computeTextSimilarity(textA: string, textB: string): number {
  const tokensA = tokenizeText(textA);
  const tokensB = tokenizeText(textB);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function normalizePhoneTail(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D+/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

@Injectable()
export class ListingFraudService {
  constructor(private readonly prisma: PrismaService) {}

  async scanProperty(propertyId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: {
        id: true,
        ownerUserId: true,
        areaId: true,
        purpose: true,
        type: true,
        title: true,
        description: true,
        owner: { select: { id: true, phone: true } },
        media: {
          where: {
            status: PropertyMediaStatus.ready,
            imageHash: { not: null },
          },
          select: { id: true, imageHash: true },
        },
      },
    });
    if (!property) return [];

    const flagsToCreate: Array<{
      propertyId: string;
      relatedPropertyId: string | null;
      type: ListingFlagType;
      score: number;
      details: string;
    }> = [];

    // 1. Duplicate / near-duplicate image hash check
    const ownHashes = property.media
      .map((m) => m.imageHash)
      .filter((h): h is string => Boolean(h));

    if (ownHashes.length > 0) {
      const otherMedia = await this.prisma.propertyMedia.findMany({
        where: {
          propertyId: { not: property.id },
          status: PropertyMediaStatus.ready,
          imageHash: { not: null },
          property: {
            deletedAt: null,
            status: { in: [PropertyStatus.active, PropertyStatus.pending] },
          },
        },
        take: 500,
        select: { propertyId: true, imageHash: true },
      });

      const matchedProperties = new Set<string>();
      for (const ownHash of ownHashes) {
        for (const candidate of otherMedia) {
          if (
            !candidate.imageHash ||
            matchedProperties.has(candidate.propertyId)
          ) {
            continue;
          }
          const distance = hammingDistance(ownHash, candidate.imageHash);
          if (distance <= MAX_DHASH_DISTANCE) {
            matchedProperties.add(candidate.propertyId);
            flagsToCreate.push({
              propertyId: property.id,
              relatedPropertyId: candidate.propertyId,
              type: ListingFlagType.duplicate_image,
              score: Number(((64 - distance) / 64).toFixed(2)),
              details: `Matches image from another listing (distance ${distance})`,
            });
          }
        }
      }
    }

    // 2. Text similarity check within same area / category
    const ownText =
      `${property.title ?? ''} ${property.description ?? ''}`.trim();
    if (ownText.length >= 20) {
      const candidates = await this.prisma.property.findMany({
        where: {
          id: { not: property.id },
          deletedAt: null,
          status: { in: [PropertyStatus.active, PropertyStatus.pending] },
          ...(property.areaId ? { areaId: property.areaId } : {}),
        },
        take: 200,
        select: { id: true, title: true, description: true },
      });

      for (const candidate of candidates) {
        const candidateText =
          `${candidate.title ?? ''} ${candidate.description ?? ''}`.trim();
        const similarity = computeTextSimilarity(ownText, candidateText);
        if (similarity >= MIN_TEXT_SIMILARITY) {
          flagsToCreate.push({
            propertyId: property.id,
            relatedPropertyId: candidate.id,
            type: ListingFlagType.similar_text,
            score: Number(similarity.toFixed(2)),
            details: `Text similarity ${Math.round(similarity * 100)}% with another listing`,
          });
        }
      }
    }

    // 3. Same-contact multi-account check
    const phoneTail = normalizePhoneTail(property.owner.phone);
    if (phoneTail) {
      const otherUsers = await this.prisma.user.findMany({
        where: {
          id: { not: property.ownerUserId },
          deletedAt: null,
          status: UserStatus.active,
          phone: { endsWith: phoneTail },
        },
        take: 5,
        select: { id: true },
      });
      if (otherUsers.length > 0) {
        flagsToCreate.push({
          propertyId: property.id,
          relatedPropertyId: null,
          type: ListingFlagType.multi_account_contact,
          score: 1,
          details: `Owner contact phone is shared across ${otherUsers.length + 1} accounts`,
        });
      }
    }

    await this.prisma.listingFlag.deleteMany({
      where: { propertyId: property.id, resolvedAt: null },
    });
    if (flagsToCreate.length > 0) {
      await this.prisma.listingFlag.createMany({ data: flagsToCreate });
    }
    return flagsToCreate;
  }
}
