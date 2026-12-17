import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PropertyStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ListModerationPropertiesQueryDto } from './list-moderation-properties-query.dto';

const moderationPropertySelect = {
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
  address: true,
  status: true,
  moderationReason: true,
  createdAt: true,
  area: { select: { name: true, city: true } },
  flags: {
    where: { resolvedAt: null },
    select: {
      id: true,
      type: true,
      score: true,
      details: true,
      relatedPropertyId: true,
    },
  },
} as const;

@Injectable()
export class ModerationService {
  constructor(private readonly prisma: PrismaService) {}

  async listPending(query: ListModerationPropertiesQueryDto) {
    const take = query.limit ?? 20;
    if (query.cursor) {
      const cursor = await this.prisma.property.findFirst({
        where: {
          id: query.cursor,
          status: PropertyStatus.pending,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!cursor) throw new NotFoundException('Moderation cursor not found');
    }

    const properties = await this.prisma.property.findMany({
      where: { status: PropertyStatus.pending, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      take: take + 1,
      select: moderationPropertySelect,
    });
    const hasMore = properties.length > take;
    const items = hasMore ? properties.slice(0, take) : properties;
    return {
      items,
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async approve(actorUserId: string, propertyId: string) {
    const now = new Date();
    return this.decide(actorUserId, propertyId, {
      status: PropertyStatus.active,
      moderationReason: null,
      verifiedAt: now,
      publishedAt: now,
    });
  }

  async reject(actorUserId: string, propertyId: string, reason: string) {
    return this.decide(actorUserId, propertyId, {
      status: PropertyStatus.rejected,
      moderationReason: reason,
      verifiedAt: null,
      publishedAt: null,
    });
  }

  private async decide(
    actorUserId: string,
    propertyId: string,
    decision: {
      status: 'active' | 'rejected';
      moderationReason: string | null;
      verifiedAt: Date | null;
      publishedAt: Date | null;
    },
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const result = await transaction.property.updateMany({
        where: {
          id: propertyId,
          status: PropertyStatus.pending,
          deletedAt: null,
        },
        data: decision,
      });
      if (result.count !== 1) {
        const exists = await transaction.property.findFirst({
          where: { id: propertyId, deletedAt: null },
          select: { id: true },
        });
        if (!exists) throw new NotFoundException('Property not found');
        throw new ConflictException(
          'Property is no longer waiting for moderation',
        );
      }

      await transaction.listingFlag.updateMany({
        where: { propertyId, resolvedAt: null },
        data: { resolvedAt: new Date() },
      });

      await transaction.auditLog.create({
        data: {
          actorUserId,
          action:
            decision.status === PropertyStatus.active
              ? 'property.approved'
              : 'property.rejected',
          entityType: 'property',
          entityId: propertyId,
          metadata: {
            previousStatus: PropertyStatus.pending,
            newStatus: decision.status,
          } satisfies Prisma.InputJsonObject,
        },
      });

      return {
        id: propertyId,
        status: decision.status,
        moderationReason: decision.moderationReason,
      };
    });
  }
}
