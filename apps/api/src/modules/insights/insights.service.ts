import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PropertyAreaUnit,
  PropertyPurpose,
  PropertyStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export function convertToMarlas(
  areaValue: number,
  unit: PropertyAreaUnit,
): number {
  if (areaValue <= 0) return 0;
  if (unit === PropertyAreaUnit.kanal) return areaValue * 20;
  if (unit === PropertyAreaUnit.sqft) return areaValue / 272.25;
  return areaValue;
}

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSectorPriceInsights() {
    const properties = await this.prisma.property.findMany({
      where: {
        status: PropertyStatus.active,
        deletedAt: null,
        purpose: PropertyPurpose.sale,
        pricePkr: { not: null, gt: 0 },
        areaValue: { not: null },
        areaUnit: { not: null },
        areaId: { not: null },
      },
      select: {
        pricePkr: true,
        areaValue: true,
        areaUnit: true,
        area: { select: { id: true, name: true, slug: true, city: true } },
      },
      take: 2000,
    });

    const buckets = new Map<
      string,
      {
        areaId: string;
        areaName: string;
        slug: string;
        city: string;
        pricesPerMarla: number[];
      }
    >();

    for (const prop of properties) {
      if (!prop.area || !prop.pricePkr || !prop.areaValue || !prop.areaUnit) {
        continue;
      }
      const marlas = convertToMarlas(Number(prop.areaValue), prop.areaUnit);
      if (marlas <= 0) continue;
      const pricePerMarla = Math.round(prop.pricePkr / marlas);

      const entry = buckets.get(prop.area.id) ?? {
        areaId: prop.area.id,
        areaName: prop.area.name,
        slug: prop.area.slug,
        city: prop.area.city,
        pricesPerMarla: [],
      };
      entry.pricesPerMarla.push(pricePerMarla);
      buckets.set(prop.area.id, entry);
    }

    return Array.from(buckets.values())
      .map((entry) => {
        const sum = entry.pricesPerMarla.reduce((acc, v) => acc + v, 0);
        return {
          areaId: entry.areaId,
          areaName: entry.areaName,
          slug: entry.slug,
          city: entry.city,
          listingCount: entry.pricesPerMarla.length,
          avgPricePerMarlaPkr: Math.round(sum / entry.pricesPerMarla.length),
          minPricePerMarlaPkr: Math.min(...entry.pricesPerMarla),
          maxPricePerMarlaPkr: Math.max(...entry.pricesPerMarla),
        };
      })
      .sort((a, b) => b.listingCount - a.listingCount);
  }

  async getPropertyPriceHistory(propertyId: string) {
    const property = await this.prisma.property.findFirst({
      where: {
        id: propertyId,
        status: PropertyStatus.active,
        deletedAt: null,
      },
      select: { id: true, pricePkr: true, createdAt: true },
    });
    if (!property) throw new NotFoundException('Published property not found');

    const history = await this.prisma.propertyPriceHistory.findMany({
      where: { propertyId },
      orderBy: { changedAt: 'asc' },
      select: { id: true, pricePkr: true, changedAt: true },
    });

    if (history.length === 0 && property.pricePkr !== null) {
      return [
        {
          id: property.id,
          pricePkr: property.pricePkr,
          changedAt: property.createdAt,
        },
      ];
    }
    return history;
  }

  async recordPriceChangeAndAlert(
    propertyId: string,
    previousPricePkr: number | null,
    newPricePkr: number,
    title: string,
  ) {
    await this.prisma.propertyPriceHistory.create({
      data: { propertyId, pricePkr: newPricePkr },
    });

    if (previousPricePkr !== null && newPricePkr < previousPricePkr) {
      const favorites = await this.prisma.favorite.findMany({
        where: { propertyId },
        select: {
          userId: true,
          user: {
            select: {
              notificationPreference: { select: { priceDropAlerts: true } },
            },
          },
        },
      });
      const recipients = favorites
        .filter(
          (fav) => fav.user.notificationPreference?.priceDropAlerts !== false,
        )
        .map((fav) => fav.userId);

      if (recipients.length > 0) {
        await this.prisma.notification.createMany({
          data: recipients.map((userId) => ({
            userId,
            type: 'property.price_drop',
            title: `Price drop on ${title}`,
            body: `Price reduced from PKR ${previousPricePkr.toLocaleString('en-PK')} to PKR ${newPricePkr.toLocaleString('en-PK')}.`,
            entityType: 'property',
            entityId: propertyId,
          })),
        });
      }
      return recipients.length;
    }
    return 0;
  }
}
