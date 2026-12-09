import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ListAreasQueryDto } from './list-areas-query.dto';

const areaSelect = {
  id: true,
  name: true,
  slug: true,
  type: true,
  city: true,
} as const;

@Injectable()
export class AreasService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(query: ListAreasQueryDto) {
    const take = query.limit ?? 20;
    const where: Prisma.AreaWhereInput = {
      active: true,
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    if (query.cursor) {
      const cursor = await this.prisma.area.findFirst({
        where: { id: query.cursor, ...where },
        select: { id: true },
      });
      if (!cursor) throw new BadRequestException('Invalid area cursor');
    }

    const areas = await this.prisma.area.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      take: take + 1,
      select: areaSelect,
    });
    const hasMore = areas.length > take;
    const items = hasMore ? areas.slice(0, take) : areas;
    return {
      items,
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    };
  }
}
