import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import { AreasService } from './areas.service';

describe('AreasService', () => {
  const prisma = {
    area: {
      findFirst: jest.fn<Promise<unknown>, [Prisma.AreaFindFirstArgs]>(),
      findMany: jest.fn<Promise<unknown[]>, [Prisma.AreaFindManyArgs]>(),
    },
  };
  const service = new AreasService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns a bounded page of active areas matching the autocomplete query', async () => {
    prisma.area.findMany.mockResolvedValue([
      {
        id: 'area-1',
        name: 'F-6',
        slug: 'f-6',
        type: 'sector',
        city: 'Islamabad',
      },
      {
        id: 'area-2',
        name: 'F-7',
        slug: 'f-7',
        type: 'sector',
        city: 'Islamabad',
      },
      {
        id: 'area-3',
        name: 'F-8',
        slug: 'f-8',
        type: 'sector',
        city: 'Islamabad',
      },
    ]);

    const result = await service.listActive({ search: 'f-', limit: 2 });

    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe('area-2');
    expect(prisma.area.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          active: true,
          name: { contains: 'f-', mode: 'insensitive' },
        },
        take: 3,
      }),
    );
  });

  it('rejects a cursor that is not an active match', async () => {
    prisma.area.findFirst.mockResolvedValue(null);

    await expect(
      service.listActive({ search: 'F-6', cursor: 'invalid-cursor' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.area.findMany).not.toHaveBeenCalled();
  });
});
