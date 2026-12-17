import { PropertyAreaUnit } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { convertToMarlas, InsightsService } from './insights.service';

describe('InsightsService', () => {
  it('converts marla, kanal, and sqft to marlas accurately', () => {
    expect(convertToMarlas(10, PropertyAreaUnit.marla)).toBe(10);
    expect(convertToMarlas(1, PropertyAreaUnit.kanal)).toBe(20);
    expect(convertToMarlas(2722.5, PropertyAreaUnit.sqft)).toBeCloseTo(10, 2);
  });

  it('aggregates sector price per marla from active sale listings', async () => {
    const prisma = {
      property: {
        findMany: jest.fn().mockResolvedValue([
          {
            pricePkr: 60_000_000,
            areaValue: 10,
            areaUnit: PropertyAreaUnit.marla,
            area: { id: 'a1', name: 'F-11', slug: 'f-11', city: 'Islamabad' },
          },
          {
            pricePkr: 100_000_000,
            areaValue: 1,
            areaUnit: PropertyAreaUnit.kanal,
            area: { id: 'a1', name: 'F-11', slug: 'f-11', city: 'Islamabad' },
          },
        ]),
      },
    };
    const service = new InsightsService(prisma as unknown as PrismaService);

    const sectors = await service.getSectorPriceInsights();
    expect(sectors).toHaveLength(1);
    expect(sectors[0]).toMatchObject({
      areaName: 'F-11',
      listingCount: 2,
      minPricePerMarlaPkr: 5_000_000,
      maxPricePerMarlaPkr: 6_000_000,
      avgPricePerMarlaPkr: 5_500_000,
    });
  });

  it('records price history and sends price-drop alerts to opted-in favoriters', async () => {
    const prisma = {
      propertyPriceHistory: { create: jest.fn() },
      favorite: {
        findMany: jest.fn().mockResolvedValue([
          {
            userId: 'u1',
            user: { notificationPreference: { priceDropAlerts: true } },
          },
          {
            userId: 'u2',
            user: { notificationPreference: { priceDropAlerts: false } },
          },
        ]),
      },
      notification: { createMany: jest.fn() },
    };
    const service = new InsightsService(prisma as unknown as PrismaService);

    const notified = await service.recordPriceChangeAndAlert(
      'p1',
      50_000_000,
      45_000_000,
      '10 Marla House',
    );
    expect(notified).toBe(1);
    expect(prisma.propertyPriceHistory.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
  });
});
