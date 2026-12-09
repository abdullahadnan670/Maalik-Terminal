import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PropertyStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreatePropertyDto } from './create-property.dto';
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
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class PropertiesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(ownerUserId: string, dto: CreatePropertyDto) {
    if (dto.areaId) {
      const area = await this.prisma.area.findFirst({
        where: { id: dto.areaId, active: true },
        select: { id: true },
      });
      if (!area) throw new BadRequestException('Select an active area');
    }

    return this.prisma.property.create({
      data: {
        ...dto,
        ownerUserId,
        status: PropertyStatus.draft,
      },
      select: propertySelect,
    });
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
    return property;
  }

  async updateMine(ownerUserId: string, id: string, dto: UpdatePropertyDto) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one property field is required');
    }
    if (dto.areaId) {
      const area = await this.prisma.area.findFirst({
        where: { id: dto.areaId, active: true },
        select: { id: true },
      });
      if (!area) throw new BadRequestException('Select an active area');
    }

    const result = await this.prisma.property.updateMany({
      where: { id, ownerUserId, deletedAt: null },
      data: dto,
    });
    if (result.count === 0) throw new NotFoundException('Property not found');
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
      data: { status: PropertyStatus.pending },
    });
    if (result.count === 0) {
      throw new ConflictException(
        'Property status changed; reload and try again',
      );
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
