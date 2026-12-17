import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PropertyMediaStatus, PropertyStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { S3StorageService } from '../storage/storage.service';
import { ListPropertiesQueryDto } from './list-properties-query.dto';
import {
  PropertySearchSort,
  SearchPropertiesQueryDto,
} from './search-properties-query.dto';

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

const searchPropertySelect = {
  id: true,
  purpose: true,
  type: true,
  title: true,
  pricePkr: true,
  areaValue: true,
  areaUnit: true,
  bedrooms: true,
  bathrooms: true,
  furnished: true,
  amenities: true,
  verifiedAt: true,
  area: { select: { name: true, city: true } },
  media: {
    where: { status: PropertyMediaStatus.ready },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    take: 1,
    select: { storageKey: true },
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

  async searchPublished(query: SearchPropertiesQueryDto, createdAfter?: Date) {
    validateSearchQuery(query);
    const take = query.limit ?? 20;
    const whereParts: Prisma.Sql[] = [
      Prisma.sql`p."status" = 'active'::"PropertyStatus"`,
      Prisma.sql`p."deletedAt" IS NULL`,
      Prisma.sql`p."pricePkr" IS NOT NULL`,
      Prisma.sql`p."purpose" IS NOT NULL`,
      Prisma.sql`p."type" IS NOT NULL`,
      Prisma.sql`p."title" IS NOT NULL`,
    ];
    const areaJoin = query.area
      ? Prisma.sql`LEFT JOIN "Area" a ON a."id" = p."areaId"`
      : Prisma.empty;

    if (query.purpose) {
      whereParts.push(
        Prisma.sql`p."purpose" = ${query.purpose}::"PropertyPurpose"`,
      );
    }
    if (query.type) {
      whereParts.push(Prisma.sql`p."type" = ${query.type}::"PropertyType"`);
    }
    if (query.area) {
      const areaSlug = query.area.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      whereParts.push(
        Prisma.sql`(
          a."slug" = ${areaSlug}
          OR a."name" ILIKE ${`%${query.area}%`}
        )`,
      );
    }
    if (query.minPrice !== undefined) {
      whereParts.push(Prisma.sql`p."pricePkr" >= ${query.minPrice}`);
    }
    if (query.maxPrice !== undefined) {
      whereParts.push(Prisma.sql`p."pricePkr" <= ${query.maxPrice}`);
    }
    if (query.minBedrooms !== undefined) {
      whereParts.push(Prisma.sql`p."bedrooms" >= ${query.minBedrooms}`);
    }
    if (query.minBathrooms !== undefined) {
      whereParts.push(Prisma.sql`p."bathrooms" >= ${query.minBathrooms}`);
    }
    if (query.furnished !== undefined) {
      whereParts.push(Prisma.sql`p."furnished" = ${query.furnished}`);
    }
    if (query.amenities?.length) {
      whereParts.push(Prisma.sql`p."amenities" @> ${query.amenities}::text[]`);
    }
    if (createdAfter) {
      whereParts.push(Prisma.sql`p."createdAt" > ${createdAfter}`);
    }
    if (
      query.minLatitude !== undefined &&
      query.maxLatitude !== undefined &&
      query.minLongitude !== undefined &&
      query.maxLongitude !== undefined
    ) {
      whereParts.push(Prisma.sql`
        p."location" && ST_MakeEnvelope(
          ${query.minLongitude}::double precision,
          ${query.minLatitude}::double precision,
          ${query.maxLongitude}::double precision,
          ${query.maxLatitude}::double precision,
          4326
        )
        AND ST_Intersects(
          p."location",
          ST_MakeEnvelope(
            ${query.minLongitude}::double precision,
            ${query.minLatitude}::double precision,
            ${query.maxLongitude}::double precision,
            ${query.maxLatitude}::double precision,
            4326
          )
        )
      `);
    }

    const where = Prisma.join(whereParts, ' AND ');
    const sort = query.sort ?? PropertySearchSort.newest;
    let cursorCondition = Prisma.empty;
    if (query.cursor) {
      const [cursor] = await this.prisma.$queryRaw<
        { id: string; createdAt: Date; pricePkr: number }[]
      >(Prisma.sql`
        SELECT p."id", p."createdAt", p."pricePkr"
        FROM "Property" p
        ${areaJoin}
        WHERE ${where} AND p."id" = ${query.cursor}::uuid
        LIMIT 1
      `);
      if (!cursor) throw new BadRequestException('Invalid search cursor');

      cursorCondition =
        sort === PropertySearchSort.priceAsc
          ? Prisma.sql`AND (p."pricePkr", p."id") > (${cursor.pricePkr}, ${cursor.id}::uuid)`
          : sort === PropertySearchSort.priceDesc
            ? Prisma.sql`AND (p."pricePkr", p."id") < (${cursor.pricePkr}, ${cursor.id}::uuid)`
            : Prisma.sql`AND (p."createdAt", p."id") < (${cursor.createdAt}, ${cursor.id}::uuid)`;
    }

    const orderBy =
      sort === PropertySearchSort.priceAsc
        ? Prisma.sql`p."pricePkr" ASC, p."id" ASC`
        : sort === PropertySearchSort.priceDesc
          ? Prisma.sql`p."pricePkr" DESC, p."id" DESC`
          : Prisma.sql`p."createdAt" DESC, p."id" DESC`;

    const matchingIds = await this.prisma.$queryRaw<
      { id: string; latitude: number | null; longitude: number | null }[]
    >(
      Prisma.sql`
        SELECT p."id",
               ST_Y(p."location")::float8 AS "latitude",
               ST_X(p."location")::float8 AS "longitude"
        FROM "Property" p
        ${areaJoin}
        WHERE ${where} ${cursorCondition}
        ORDER BY ${orderBy}
        LIMIT ${take + 1}
      `,
    );
    const hasMore = matchingIds.length > take;
    const pageIds = matchingIds.slice(0, take).map(({ id }) => id);
    const properties = pageIds.length
      ? await this.prisma.property.findMany({
          where: { id: { in: pageIds } },
          select: searchPropertySelect,
        })
      : [];
    const propertyById = new Map(
      properties.map((property) => [property.id, property]),
    );
    const locationById = new Map(
      matchingIds.map(({ id, latitude, longitude }) => [
        id,
        { latitude, longitude },
      ]),
    );
    const resolvedItems = await Promise.all(
      pageIds.map(async (id) => {
        const property = propertyById.get(id);
        if (!property) return null;
        const { media, ...listing } = property;
        const cover = media[0];
        const location = locationById.get(id);
        return {
          ...listing,
          latitude: location?.latitude ?? null,
          longitude: location?.longitude ?? null,
          coverUrl: cover?.storageKey
            ? await this.storage.getPrivateObjectUrl(cover.storageKey)
            : null,
        };
      }),
    );
    const items = resolvedItems.filter((item) => item !== null);

    return {
      items,
      nextCursor: hasMore ? (pageIds.at(-1) ?? null) : null,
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

function validateSearchQuery(query: SearchPropertiesQueryDto): void {
  if (
    query.minPrice !== undefined &&
    query.maxPrice !== undefined &&
    query.minPrice > query.maxPrice
  ) {
    throw new BadRequestException('Minimum price cannot exceed maximum price');
  }

  const bounds = [
    query.minLatitude,
    query.maxLatitude,
    query.minLongitude,
    query.maxLongitude,
  ];
  const suppliedBounds = bounds.filter((value) => value !== undefined).length;
  if (suppliedBounds !== 0 && suppliedBounds !== bounds.length) {
    throw new BadRequestException('All map bounds must be provided together');
  }
  if (
    query.minLatitude !== undefined &&
    query.maxLatitude !== undefined &&
    query.minLatitude >= query.maxLatitude
  ) {
    throw new BadRequestException(
      'Minimum latitude must be below maximum latitude',
    );
  }
  if (
    query.minLongitude !== undefined &&
    query.maxLongitude !== undefined &&
    query.minLongitude >= query.maxLongitude
  ) {
    throw new BadRequestException(
      'Minimum longitude must be below maximum longitude',
    );
  }
}
