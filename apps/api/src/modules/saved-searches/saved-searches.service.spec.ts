import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { PrismaService } from '../../database/prisma.service';
import { SearchPropertiesQueryDto } from '../properties/search-properties-query.dto';
import {
  SAVED_SEARCH_DIGEST_QUEUE,
  SAVED_SEARCH_DIGEST_SCHEDULE_ID,
} from './saved-searches.constants';
import { CreateSavedSearchDto } from './create-saved-search.dto';
import { SavedSearchesService } from './saved-searches.service';

describe('SavedSearchesService', () => {
  const prisma = {
    savedSearch: {
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      findFirstOrThrow: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const queue = { upsertJobScheduler: jest.fn() };
  let service: SavedSearchesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        SavedSearchesService,
        { provide: PrismaService, useValue: prisma },
        { provide: getQueueToken(SAVED_SEARCH_DIGEST_QUEUE), useValue: queue },
      ],
    }).compile();
    service = moduleRef.get(SavedSearchesService);
  });

  it('stores validated filters without pagination cursors', async () => {
    prisma.savedSearch.count.mockResolvedValue(0);
    prisma.savedSearch.create.mockResolvedValue({
      id: 'saved-search-1',
      name: 'F-6 sale',
      filters: { purpose: 'sale', area: 'F-6' },
      emailEnabled: true,
    });
    const filters = Object.assign(new SearchPropertiesQueryDto(), {
      purpose: 'sale',
      area: 'F-6',
      cursor: '44f80744-d3ef-4f5b-ad09-1d3e6ab9a32f',
      limit: 50,
    });

    await service.create(
      'user-1',
      Object.assign(new CreateSavedSearchDto(), {
        name: 'F-6 sale',
        filters,
      }),
    );

    expect(prisma.savedSearch.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          userId: 'user-1',
          name: 'F-6 sale',
          filters: { purpose: 'sale', area: 'F-6' },
          emailEnabled: true,
        },
      }),
    );
  });

  it('rejects empty filters and caps saved searches per user', async () => {
    prisma.savedSearch.count.mockResolvedValue(0);
    await expect(
      service.create(
        'user-1',
        Object.assign(new CreateSavedSearchDto(), {
          name: 'Empty',
          filters: new SearchPropertiesQueryDto(),
        }),
      ),
    ).rejects.toThrow('At least one search filter is required');

    prisma.savedSearch.count.mockResolvedValue(50);
    await expect(
      service.create(
        'user-1',
        Object.assign(new CreateSavedSearchDto(), {
          name: 'F-6',
          filters: Object.assign(new SearchPropertiesQueryDto(), {
            area: 'F-6',
          }),
        }),
      ),
    ).rejects.toThrow('A user can save at most 50 searches');
  });

  it('scopes updates and deletions to the owning user', async () => {
    prisma.savedSearch.updateMany.mockResolvedValue({ count: 0 });
    prisma.savedSearch.deleteMany.mockResolvedValue({ count: 0 });

    await expect(
      service.update('user-1', 'saved-search-1', { emailEnabled: false }),
    ).rejects.toThrow('Saved search not found');
    await expect(service.remove('user-1', 'saved-search-1')).rejects.toThrow(
      'Saved search not found',
    );
    expect(prisma.savedSearch.updateMany).toHaveBeenCalledWith({
      where: { id: 'saved-search-1', userId: 'user-1' },
      data: { emailEnabled: false },
    });
    expect(prisma.savedSearch.deleteMany).toHaveBeenCalledWith({
      where: { id: 'saved-search-1', userId: 'user-1' },
    });
  });

  it('upserts one daily Karachi digest scheduler on app startup', async () => {
    await service.onModuleInit();

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      SAVED_SEARCH_DIGEST_SCHEDULE_ID,
      { pattern: '0 9 * * *', tz: 'Asia/Karachi' },
      expect.objectContaining({ name: 'send-daily-digests', data: {} }),
    );
  });
});
