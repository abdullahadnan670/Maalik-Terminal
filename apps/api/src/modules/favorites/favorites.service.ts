import { Injectable, NotFoundException } from '@nestjs/common';
import { PropertyStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import { S3StorageService } from '../storage/storage.service';

const favoritePropertySelect = {
  id: true,
  title: true,
  purpose: true,
  pricePkr: true,
  areaValue: true,
  areaUnit: true,
  bedrooms: true,
  bathrooms: true,
  verifiedAt: true,
  area: { select: { name: true, city: true } },
  media: {
    where: { status: 'ready' },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    take: 1,
    select: { storageKey: true },
  },
} satisfies Prisma.PropertySelect;

@Injectable()
export class FavoritesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  async list(userId: string, query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 20;
    const rows = await this.prisma.favorite.findMany({
      where: {
        userId,
        ...(query.cursor ? { propertyId: { gt: query.cursor } } : {}),
        property: {
          is: {
            status: PropertyStatus.active,
            deletedAt: null,
            title: { not: null },
            purpose: { not: null },
            pricePkr: { not: null },
          },
        },
      },
      orderBy: { propertyId: 'asc' },
      take: limit + 1,
      select: {
        propertyId: true,
        property: { select: favoritePropertySelect },
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const resolvedItems = await Promise.all(
      page.map(async ({ property }) => {
        if (
          property.title === null ||
          property.purpose === null ||
          property.pricePkr === null
        ) {
          return null;
        }
        const cover = property.media[0];
        return {
          id: property.id,
          title: property.title,
          purpose: property.purpose,
          pricePkr: property.pricePkr,
          sector: property.area?.name ?? undefined,
          city: property.area?.city ?? undefined,
          areaValue:
            property.areaValue === null
              ? undefined
              : Number(property.areaValue),
          areaUnit: property.areaUnit ?? undefined,
          bedrooms: property.bedrooms ?? undefined,
          bathrooms: property.bathrooms ?? undefined,
          verified: Boolean(property.verifiedAt),
          coverUrl: cover?.storageKey
            ? await this.storage.getPrivateObjectUrl(cover.storageKey)
            : undefined,
        };
      }),
    );
    const items = resolvedItems.filter((item) => item !== null);
    return {
      items,
      nextCursor: hasMore ? (page.at(-1)?.propertyId ?? null) : null,
    };
  }

  async getStatus(userId: string, propertyIds: string[]) {
    const favorites = await this.prisma.favorite.findMany({
      where: { userId, propertyId: { in: propertyIds } },
      select: { propertyId: true },
    });
    return { favoriteIds: favorites.map(({ propertyId }) => propertyId) };
  }

  async add(userId: string, propertyId: string) {
    const property = await this.prisma.property.findFirst({
      where: {
        id: propertyId,
        status: PropertyStatus.active,
        deletedAt: null,
        title: { not: null },
        purpose: { not: null },
        pricePkr: { not: null },
      },
      select: { id: true },
    });
    if (!property) throw new NotFoundException('Published property not found');

    await this.prisma.favorite.upsert({
      where: { userId_propertyId: { userId, propertyId } },
      create: { userId, propertyId },
      update: {},
    });
    return { propertyId, favorited: true };
  }

  async remove(userId: string, propertyId: string) {
    await this.prisma.favorite.deleteMany({ where: { userId, propertyId } });
    return { propertyId, favorited: false };
  }
}
