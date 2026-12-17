import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import { SearchPropertiesQueryDto } from '../properties/search-properties-query.dto';
import {
  SAVED_SEARCH_DIGEST_JOB,
  SAVED_SEARCH_DIGEST_QUEUE,
  SAVED_SEARCH_DIGEST_SCHEDULE_ID,
  SavedSearchDigestJob,
} from './saved-searches.constants';
import { CreateSavedSearchDto } from './create-saved-search.dto';
import { UpdateSavedSearchDto } from './update-saved-search.dto';

const maxSavedSearchesPerUser = 50;

@Injectable()
export class SavedSearchesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(SAVED_SEARCH_DIGEST_QUEUE)
    private readonly digestQueue: Queue<SavedSearchDigestJob>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.digestQueue.upsertJobScheduler(
      SAVED_SEARCH_DIGEST_SCHEDULE_ID,
      { pattern: '0 9 * * *', tz: 'Asia/Karachi' },
      {
        name: SAVED_SEARCH_DIGEST_JOB,
        data: {},
        opts: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 60_000 },
          removeOnComplete: true,
          removeOnFail: false,
        },
      },
    );
  }

  async list(userId: string, query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 20;
    const cursor = query.cursor
      ? await this.prisma.savedSearch.findFirst({
          where: { id: query.cursor, userId },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid saved search cursor');
    }

    const items = await this.prisma.savedSearch.findMany({
      where: {
        userId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        name: true,
        filters: true,
        emailEnabled: true,
        createdAt: true,
      },
    });
    const hasMore = items.length > limit;
    const page = hasMore ? items.slice(0, limit) : items;
    return {
      items: page,
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async create(userId: string, dto: CreateSavedSearchDto) {
    const count = await this.prisma.savedSearch.count({ where: { userId } });
    if (count >= maxSavedSearchesPerUser) {
      throw new ConflictException('A user can save at most 50 searches');
    }
    const filters = toSavedSearchFilters(dto.filters);
    if (Object.keys(filters).length === 0) {
      throw new BadRequestException('At least one search filter is required');
    }
    return this.prisma.savedSearch.create({
      data: {
        userId,
        name: dto.name,
        filters,
        emailEnabled: dto.emailEnabled ?? true,
      },
      select: {
        id: true,
        name: true,
        filters: true,
        emailEnabled: true,
        createdAt: true,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateSavedSearchDto) {
    if (dto.name === undefined && dto.emailEnabled === undefined) {
      throw new BadRequestException(
        'At least one saved search field is required',
      );
    }
    const result = await this.prisma.savedSearch.updateMany({
      where: { id, userId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.emailEnabled !== undefined
          ? { emailEnabled: dto.emailEnabled }
          : {}),
      },
    });
    if (result.count !== 1)
      throw new NotFoundException('Saved search not found');
    return this.prisma.savedSearch.findFirstOrThrow({
      where: { id, userId },
      select: {
        id: true,
        name: true,
        filters: true,
        emailEnabled: true,
        createdAt: true,
      },
    });
  }

  async remove(userId: string, id: string) {
    const result = await this.prisma.savedSearch.deleteMany({
      where: { id, userId },
    });
    if (result.count !== 1)
      throw new NotFoundException('Saved search not found');
    return { id, deleted: true };
  }
}

function toSavedSearchFilters(
  filters: SearchPropertiesQueryDto,
): Prisma.InputJsonObject {
  return {
    ...(filters.purpose !== undefined ? { purpose: filters.purpose } : {}),
    ...(filters.type !== undefined ? { type: filters.type } : {}),
    ...(filters.area !== undefined ? { area: filters.area } : {}),
    ...(filters.minPrice !== undefined ? { minPrice: filters.minPrice } : {}),
    ...(filters.maxPrice !== undefined ? { maxPrice: filters.maxPrice } : {}),
    ...(filters.minBedrooms !== undefined
      ? { minBedrooms: filters.minBedrooms }
      : {}),
    ...(filters.minBathrooms !== undefined
      ? { minBathrooms: filters.minBathrooms }
      : {}),
    ...(filters.furnished !== undefined
      ? { furnished: filters.furnished }
      : {}),
    ...(filters.amenities !== undefined
      ? { amenities: filters.amenities }
      : {}),
    ...(filters.sort !== undefined ? { sort: filters.sort } : {}),
    ...(filters.minLatitude !== undefined
      ? { minLatitude: filters.minLatitude }
      : {}),
    ...(filters.maxLatitude !== undefined
      ? { maxLatitude: filters.maxLatitude }
      : {}),
    ...(filters.minLongitude !== undefined
      ? { minLongitude: filters.minLongitude }
      : {}),
    ...(filters.maxLongitude !== undefined
      ? { maxLongitude: filters.maxLongitude }
      : {}),
  };
}
