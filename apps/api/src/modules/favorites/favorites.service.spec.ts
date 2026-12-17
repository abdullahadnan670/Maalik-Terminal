import { Test } from '@nestjs/testing';
import { PropertyStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { S3StorageService } from '../storage/storage.service';
import { FavoritesService } from './favorites.service';

describe('FavoritesService', () => {
  const prisma = {
    favorite: {
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    property: { findFirst: jest.fn() },
  };
  const storage = { getPrivateObjectUrl: jest.fn() };
  let service: FavoritesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        FavoritesService,
        { provide: PrismaService, useValue: prisma },
        { provide: S3StorageService, useValue: storage },
      ],
    }).compile();
    service = moduleRef.get(FavoritesService);
  });

  it('adds a published property idempotently for the authenticated user', async () => {
    prisma.property.findFirst.mockResolvedValue({ id: 'property-1' });
    prisma.favorite.upsert.mockResolvedValue({});

    await expect(service.add('user-1', 'property-1')).resolves.toEqual({
      propertyId: 'property-1',
      favorited: true,
    });
    expect(prisma.property.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'property-1',
        status: PropertyStatus.active,
        deletedAt: null,
        title: { not: null },
        purpose: { not: null },
        pricePkr: { not: null },
      },
      select: { id: true },
    });
    expect(prisma.favorite.upsert).toHaveBeenCalledWith({
      where: {
        userId_propertyId: { userId: 'user-1', propertyId: 'property-1' },
      },
      create: { userId: 'user-1', propertyId: 'property-1' },
      update: {},
    });
  });

  it('does not expose favorites owned by other users in status checks', async () => {
    prisma.favorite.findMany.mockResolvedValue([{ propertyId: 'property-1' }]);

    await expect(
      service.getStatus('user-1', ['property-1', 'property-2']),
    ).resolves.toEqual({ favoriteIds: ['property-1'] });
    expect(prisma.favorite.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        propertyId: { in: ['property-1', 'property-2'] },
      },
      select: { propertyId: true },
    });
  });

  it('returns a bounded page with a stable property cursor', async () => {
    prisma.favorite.findMany.mockResolvedValue([
      {
        propertyId: 'property-1',
        property: {
          id: 'property-1',
          title: 'Home',
          purpose: 'sale',
          pricePkr: 25_000_000,
          areaValue: '10',
          areaUnit: 'marla',
          bedrooms: 4,
          bathrooms: 3,
          verifiedAt: null,
          area: { name: 'F-6', city: 'Islamabad' },
          media: [{ storageKey: 'private/home.webp' }],
        },
      },
      {
        propertyId: 'property-2',
        property: {
          id: 'property-2',
          title: 'Another home',
          purpose: 'sale',
          pricePkr: 30_000_000,
          areaValue: null,
          areaUnit: null,
          bedrooms: null,
          bathrooms: null,
          verifiedAt: null,
          area: null,
          media: [],
        },
      },
    ]);
    storage.getPrivateObjectUrl.mockResolvedValue('https://private/image');

    await expect(service.list('user-1', { limit: 1 })).resolves.toMatchObject({
      items: [{ id: 'property-1', coverUrl: 'https://private/image' }],
      nextCursor: 'property-1',
    });
    expect(prisma.favorite.findMany).toHaveBeenCalledTimes(1);
  });

  it('removes a favorite idempotently', async () => {
    prisma.favorite.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.remove('user-1', 'property-1')).resolves.toEqual({
      propertyId: 'property-1',
      favorited: false,
    });
    expect(prisma.favorite.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', propertyId: 'property-1' },
    });
  });
});
