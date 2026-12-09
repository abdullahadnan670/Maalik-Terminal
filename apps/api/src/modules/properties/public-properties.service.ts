import { Injectable, NotFoundException } from '@nestjs/common';
import { PropertyMediaStatus, PropertyStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { S3StorageService } from '../storage/storage.service';
import { ListPropertiesQueryDto } from './list-properties-query.dto';

const publicPropertySelect = {
  id: true,
  purpose: true,
  type: true,
  title: true,
  description: true,
  pricePkr: true,
  areaValue: true,
  areaUnit: true,
  bedrooms: true,
  bathrooms: true,
  furnished: true,
  amenities: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
  area: { select: { name: true, city: true } },
  owner: {
    select: {
      name: true,
      avatarUrl: true,
      agentProfile: {
        select: {
          agencyName: true,
          verificationStatus: true,
        },
      },
    },
  },
  media: {
    where: { status: PropertyMediaStatus.ready },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      storageKey: true,
      width: true,
      height: true,
      order: true,
    },
  },
} satisfies Prisma.PropertySelect;

@Injectable()
export class PublicPropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  async listForSitemap(query: ListPropertiesQueryDto) {
    const take = query.limit ?? 50;
    if (query.cursor) {
      const cursor = await this.prisma.property.findFirst({
        where: {
          id: query.cursor,
          status: PropertyStatus.active,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!cursor) throw new NotFoundException('Sitemap cursor not found');
    }

    const properties = await this.prisma.property.findMany({
      where: { status: PropertyStatus.active, deletedAt: null },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      take: take + 1,
      select: { id: true, updatedAt: true },
    });
    const hasMore = properties.length > take;
    const items = hasMore ? properties.slice(0, take) : properties;
    return {
      items,
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async getPublished(propertyId: string) {
    const property = await this.prisma.property.findFirst({
      where: {
        id: propertyId,
        status: PropertyStatus.active,
        deletedAt: null,
      },
      select: publicPropertySelect,
    });
    if (!property) throw new NotFoundException('Property not found');

    const [location] = await this.prisma.$queryRaw<
      { latitude: number | null; longitude: number | null }[]
    >`
      SELECT ST_Y("location")::float8 AS "latitude",
             ST_X("location")::float8 AS "longitude"
      FROM "Property"
      WHERE "id" = ${propertyId}::uuid
        AND "status" = 'active'
        AND "deletedAt" IS NULL
    `;

    return {
      ...property,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      media: await Promise.all(
        property.media.map(async (media) => ({
          id: media.id,
          width: media.width,
          height: media.height,
          order: media.order,
          url: media.storageKey
            ? await this.storage.getPrivateObjectUrl(media.storageKey)
            : null,
        })),
      ),
    };
  }

  async revealContact(propertyId: string) {
    const property = await this.prisma.property.findFirst({
      where: {
        id: propertyId,
        status: PropertyStatus.active,
        deletedAt: null,
      },
      select: { owner: { select: { phone: true } } },
    });
    const phone = property?.owner.phone;
    if (!phone) throw new NotFoundException('Contact is not available');
    return { phone };
  }
}
