import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserStatus } from '@prisma/client';
import type { Job } from 'bullmq';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { PublicPropertiesService } from '../properties/public-properties.service';
import { SearchPropertiesQueryDto } from '../properties/search-properties-query.dto';
import {
  SAVED_SEARCH_DIGEST_JOB,
  SAVED_SEARCH_DIGEST_QUEUE,
  SavedSearchDigestJob,
} from './saved-searches.constants';
import { SmtpMailerService } from './smtp-mailer.service';

const digestBatchSize = 100;
const digestListingLimit = 10;

@Processor(SAVED_SEARCH_DIGEST_QUEUE)
@Injectable()
export class SavedSearchDigestProcessor extends WorkerHost {
  constructor(
    private readonly prisma: PrismaService,
    private readonly properties: PublicPropertiesService,
    private readonly mailer: SmtpMailerService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async process(job: Job<SavedSearchDigestJob>): Promise<void> {
    if (job.name !== SAVED_SEARCH_DIGEST_JOB) return;

    const digestDate = getKarachiDigestDate(new Date());
    let cursor: string | undefined;
    while (true) {
      const searches = await this.prisma.savedSearch.findMany({
        where: {
          emailEnabled: true,
          ...(cursor ? { id: { gt: cursor } } : {}),
          user: {
            is: {
              email: { not: null },
              status: UserStatus.active,
              deletedAt: null,
            },
          },
        },
        orderBy: { id: 'asc' },
        take: digestBatchSize,
        select: {
          id: true,
          name: true,
          filters: true,
          createdAt: true,
          user: { select: { email: true } },
        },
      });
      if (searches.length === 0) return;

      for (const savedSearch of searches) {
        await this.sendDigest(savedSearch, digestDate);
      }
      if (searches.length < digestBatchSize) return;
      cursor = searches.at(-1)?.id;
    }
  }

  private async sendDigest(
    savedSearch: {
      id: string;
      name: string;
      filters: Prisma.JsonValue;
      createdAt: Date;
      user: { email: string | null };
    },
    digestDate: Date,
  ): Promise<void> {
    const key = {
      savedSearchId_digestDate: {
        savedSearchId: savedSearch.id,
        digestDate,
      },
    };
    await this.prisma.savedSearchDigest.createMany({
      data: [{ savedSearchId: savedSearch.id, digestDate }],
      skipDuplicates: true,
    });
    const now = new Date();
    const claim = await this.prisma.savedSearchDigest.updateMany({
      where: {
        ...key.savedSearchId_digestDate,
        sentAt: null,
        OR: [{ claimExpiresAt: null }, { claimExpiresAt: { lt: now } }],
      },
      data: { claimExpiresAt: new Date(now.getTime() + 5 * 60_000) },
    });
    if (claim.count !== 1) return;

    try {
      const previousDigest = await this.prisma.savedSearchDigest.findFirst({
        where: {
          savedSearchId: savedSearch.id,
          digestDate: { lt: digestDate },
          sentAt: { not: null },
        },
        orderBy: { digestDate: 'desc' },
        select: { sentAt: true },
      });
      const filters = parseSavedSearchFilters(savedSearch.filters);
      const result = await this.properties.searchPublished(
        { ...filters, limit: digestListingLimit },
        previousDigest?.sentAt ?? savedSearch.createdAt,
      );
      const listings = result.items.filter(
        (item) => item.title !== null && item.pricePkr !== null,
      );
      if (listings.length > 0 && savedSearch.user.email) {
        const siteUrl = this.config.getOrThrow<string>('NEXT_PUBLIC_SITE_URL');
        const lines = listings.map(
          (item) =>
            `- ${item.title} — PKR ${item.pricePkr}\n  ${siteUrl}/properties/${item.id}`,
        );
        await this.mailer.sendText(
          savedSearch.user.email,
          `New listings for ${savedSearch.name}`,
          [
            `New properties match your saved search: ${savedSearch.name}`,
            '',
            ...lines,
          ].join('\n'),
        );
      }

      await this.prisma.savedSearchDigest.update({
        where: key,
        data: { sentAt: new Date(), claimExpiresAt: null },
      });
    } catch (error) {
      await this.prisma.savedSearchDigest.updateMany({
        where: { ...key.savedSearchId_digestDate, sentAt: null },
        data: { claimExpiresAt: null },
      });
      throw error;
    }
  }
}

function parseSavedSearchFilters(
  value: Prisma.JsonValue,
): SearchPropertiesQueryDto {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Saved search filters are not a JSON object');
  }
  const filters = plainToInstance(SearchPropertiesQueryDto, value);
  const errors = validateSync(filters, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length > 0) {
    throw new Error('Saved search contains invalid filters');
  }
  return filters;
}

function getKarachiDigestDate(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find(({ type }) => type === 'year')?.value;
  const month = parts.find(({ type }) => type === 'month')?.value;
  const day = parts.find(({ type }) => type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error('Could not determine the Karachi digest date');
  }
  return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
}
