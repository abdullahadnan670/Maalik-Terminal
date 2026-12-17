import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PropertyStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreatePropertyDto } from './create-property.dto';
import { ListingFraudService } from './listing-fraud.service';
import { ListPropertiesQueryDto } from './list-properties-query.dto';
import { UpdatePropertyDto } from './update-property.dto';

const propertySelect = {
  id: true,
  ownerUserId: true,
  areaId: true,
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
  address: true,
  status: true,
  moderationReason: true,
  createdAt: true,
  updatedAt: true,
  area: {
    select: {
      name: true,
      city: true,
    },
  },
} as const;

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly listingFraud?: ListingFraudService,
  ) {}

  async create(ownerUserId: string, dto: CreatePropertyDto) {
    const { latitude, longitude, ...propertyData } = dto;
    validateLocationPair(latitude, longitude);
    if (dto.areaId) {
      const area = await this.prisma.area.findFirst({
        where: { id: dto.areaId, active: true },
        select: { id: true },
      });
      if (!area) throw new BadRequestException('Select an active area');
    }

    const id = await this.prisma.$transaction(async (transaction) => {
      const property = await transaction.property.create({
        data: {
          ...propertyData,
          ownerUserId,
          status: PropertyStatus.draft,
        },
        select: { id: true },
      });
      if (latitude != null && longitude != null) {
        await transaction.$executeRaw`
          UPDATE "Property"
          SET "location" = ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)
          WHERE "id" = ${property.id}::uuid
        `;
      }
      return property.id;
    });
    return this.getMine(ownerUserId, id);
  }

  async listMine(ownerUserId: string, query: ListPropertiesQueryDto) {
    const take = query.limit ?? 20;
    if (query.cursor) {
      const cursor = await this.prisma.property.findUnique({
        where: { id: query.cursor },
        select: { ownerUserId: true, deletedAt: true },
      });
      if (!cursor || cursor.ownerUserId !== ownerUserId || cursor.deletedAt) {
        throw new BadRequestException('Invalid property cursor');
      }
    }

    const properties = await this.prisma.property.findMany({
      where: { ownerUserId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      take: take + 1,
      select: propertySelect,
    });
    const hasMore = properties.length > take;
    const items = hasMore ? properties.slice(0, take) : properties;
    return {
      items,
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async getMine(ownerUserId: string, id: string) {
    const property = await this.prisma.property.findFirst({
      where: { id, ownerUserId, deletedAt: null },
      select: propertySelect,
    });
    if (!property) throw new NotFoundException('Property not found');
    const [location] = await this.prisma.$queryRaw<
      { latitude: number | null; longitude: number | null }[]
    >`
      SELECT ST_Y("location")::float8 AS "latitude",
             ST_X("location")::float8 AS "longitude"
      FROM "Property"
      WHERE "id" = ${id}::uuid
        AND "ownerUserId" = ${ownerUserId}::uuid
        AND "deletedAt" IS NULL
    `;
    return {
      ...property,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
    };
  }

  async updateMine(ownerUserId: string, id: string, dto: UpdatePropertyDto) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one property field is required');
    }
    const { latitude, longitude, ...propertyData } = dto;
    validateLocationPair(latitude, longitude);
    if (dto.areaId) {
      const area = await this.prisma.area.findFirst({
        where: { id: dto.areaId, active: true },
        select: { id: true },
      });
      if (!area) throw new BadRequestException('Select an active area');
    }

    await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.property.updateMany({
        where: { id, ownerUserId, deletedAt: null },
        data: propertyData,
      });
      if (result.count === 0) throw new NotFoundException('Property not found');
      if (latitude !== undefined && longitude !== undefined) {
        if (latitude === null && longitude === null) {
          await transaction.$executeRaw`
            UPDATE "Property"
            SET "location" = NULL
            WHERE "id" = ${id}::uuid
              AND "ownerUserId" = ${ownerUserId}::uuid
              AND "deletedAt" IS NULL
          `;
        } else if (latitude !== null && longitude !== null) {
          await transaction.$executeRaw`
            UPDATE "Property"
            SET "location" = ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)
            WHERE "id" = ${id}::uuid
              AND "ownerUserId" = ${ownerUserId}::uuid
              AND "deletedAt" IS NULL
          `;
        }
      }
    });
    return this.getMine(ownerUserId, id);
  }

  async submitMine(ownerUserId: string, id: string) {
    const property = await this.prisma.property.findFirst({
      where: { id, ownerUserId, deletedAt: null },
      select: {
        status: true,
        purpose: true,
        type: true,
        title: true,
        description: true,
        pricePkr: true,
        areaValue: true,
        areaUnit: true,
        areaId: true,
      },
    });
    if (!property) throw new NotFoundException('Property not found');
    if (
      property.status !== PropertyStatus.draft &&
      property.status !== PropertyStatus.rejected
    ) {
      throw new ConflictException(
        'Only draft or rejected properties can be submitted',
      );
    }
    if (
      !property.purpose ||
      !property.type ||
      !property.title ||
      !property.description ||
      property.pricePkr === null ||
      property.areaValue === null ||
      !property.areaUnit ||
      !property.areaId
    ) {
      throw new BadRequestException(
        'Complete all required listing details before submitting',
      );
    }
    const area = await this.prisma.area.findFirst({
      where: { id: property.areaId, active: true },
      select: { id: true },
    });
    if (!area) throw new BadRequestException('Select an active area');

    const result = await this.prisma.property.updateMany({
      where: {
        id,
        ownerUserId,
        deletedAt: null,
        status: { in: [PropertyStatus.draft, PropertyStatus.rejected] },
      },
      data: { status: PropertyStatus.pending, moderationReason: null },
    });
    if (result.count === 0) {
      throw new ConflictException(
        'Property status changed; reload and try again',
      );
    }
    if (this.listingFraud) {
      await this.listingFraud.scanProperty(id);
    }
    return this.getMine(ownerUserId, id);
  }

  async deleteMine(ownerUserId: string, id: string) {
    const result = await this.prisma.property.updateMany({
      where: { id, ownerUserId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (result.count === 0) throw new NotFoundException('Property not found');
  }
}

function validateLocationPair(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): void {
  const hasLatitude = latitude !== undefined;
  const hasLongitude = longitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    throw new BadRequestException(
      'Latitude and longitude must be provided together',
    );
  }
  if ((latitude === null) !== (longitude === null)) {
    throw new BadRequestException(
      'Latitude and longitude must both be set or both be cleared',
    );
  }
}
