import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { PublicPropertiesService } from '../properties/public-properties.service';
import {
  SAVED_SEARCH_DIGEST_JOB,
  SavedSearchDigestJob,
} from './saved-searches.constants';
import { SavedSearchDigestProcessor } from './saved-search-digest.processor';
import { SmtpMailerService } from './smtp-mailer.service';

describe('SavedSearchDigestProcessor', () => {
  const search = {
    id: 'saved-search-1',
    name: 'F-6 sale',
    filters: { purpose: 'sale', area: 'F-6' },
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    user: { email: 'person@example.com' },
  };
  const prisma = {
    savedSearch: { findMany: jest.fn() },
    savedSearchDigest: {
      createMany: jest.fn(),
      updateMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const properties = { searchPublished: jest.fn() };
  const mailer = { sendText: jest.fn() };
  const config = {
    getOrThrow: jest.fn().mockReturnValue('http://localhost:3000'),
  };
  let processor: SavedSearchDigestProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    config.getOrThrow.mockReturnValue('http://localhost:3000');
    prisma.savedSearch.findMany
      .mockResolvedValueOnce([search])
      .mockResolvedValue([]);
    prisma.savedSearchDigest.createMany.mockResolvedValue({ count: 1 });
    prisma.savedSearchDigest.updateMany.mockResolvedValue({ count: 1 });
    prisma.savedSearchDigest.findFirst.mockResolvedValue(null);
    prisma.savedSearchDigest.update.mockResolvedValue({});
    properties.searchPublished.mockResolvedValue({
      items: [{ id: 'property-1', title: 'Home', pricePkr: 25_000_000 }],
    });
    mailer.sendText.mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      providers: [
        SavedSearchDigestProcessor,
        { provide: PrismaService, useValue: prisma },
        { provide: PublicPropertiesService, useValue: properties },
        { provide: SmtpMailerService, useValue: mailer },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    processor = moduleRef.get(SavedSearchDigestProcessor);
  });

  it('sends a bounded digest and records the date after successful delivery', async () => {
    await processor.process({
      name: SAVED_SEARCH_DIGEST_JOB,
    } as Job<SavedSearchDigestJob>);

    expect(properties.searchPublished).toHaveBeenCalledWith(
      { purpose: 'sale', area: 'F-6', limit: 10 },
      search.createdAt,
    );
    expect(mailer.sendText).toHaveBeenCalledWith(
      'person@example.com',
      'New listings for F-6 sale',
      expect.stringContaining('http://localhost:3000/properties/property-1'),
    );
    expect(prisma.savedSearchDigest.update).toHaveBeenCalledTimes(1);
  });

  it('does not send a digest when another run already claimed the date', async () => {
    prisma.savedSearchDigest.updateMany.mockResolvedValue({ count: 0 });

    await processor.process({
      name: SAVED_SEARCH_DIGEST_JOB,
    } as Job<SavedSearchDigestJob>);

    expect(properties.searchPublished).not.toHaveBeenCalled();
    expect(mailer.sendText).not.toHaveBeenCalled();
  });

  it('releases the claim and surfaces SMTP errors for BullMQ retries', async () => {
    const error = new Error('SMTP unavailable');
    mailer.sendText.mockRejectedValue(error);

    await expect(
      processor.process({
        name: SAVED_SEARCH_DIGEST_JOB,
      } as Job<SavedSearchDigestJob>),
    ).rejects.toThrow(error);
    expect(prisma.savedSearchDigest.updateMany).toHaveBeenCalledTimes(2);
  });
});
