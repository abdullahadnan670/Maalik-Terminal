import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PropertyMediaStatus } from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../database/prisma.service';
import { S3StorageService } from '../storage/storage.service';
import {
  PROPERTY_MEDIA_ALLOWED_TYPES,
  PROPERTY_MEDIA_MAX_BYTES,
  PROPERTY_MEDIA_QUEUE,
} from './property-media.constants';
import type { PropertyMediaJob } from './property-media.constants';
import { computeImageDHash } from './listing-fraud.service';

const maxImagePixels = 40_000_000;
const maxImageDimension = 2048;
const allowedImageFormats = new Set(['jpeg', 'png', 'webp']);

@Processor(PROPERTY_MEDIA_QUEUE)
@Injectable()
export class PropertyMediaProcessor extends WorkerHost {
  private readonly logger = new Logger(PropertyMediaProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {
    super();
  }

  async process(job: Job<PropertyMediaJob>): Promise<void> {
    const media = await this.prisma.propertyMedia.findUnique({
      where: { id: job.data.mediaId },
    });
    if (!media) return;

    if (
      media.status === PropertyMediaStatus.ready ||
      media.status === PropertyMediaStatus.failed
    ) {
      if (media.sourceKey)
        await this.removeSourceObject(media.id, media.sourceKey);
      return;
    }
    if (media.status !== PropertyMediaStatus.processing) return;
    if (!media.sourceKey) {
      await this.markFailed(media.id);
      return;
    }

    try {
      await this.processImage(media.id, media.propertyId, media.sourceKey);
    } catch (error) {
      this.logger.error(
        `Property image processing failed for media ${media.id}`,
        error instanceof Error ? error.stack : undefined,
      );
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
        const latest = await this.prisma.propertyMedia.findUnique({
          where: { id: media.id },
          select: { status: true, sourceKey: true },
        });
        if (latest?.status === PropertyMediaStatus.processing) {
          await this.markFailed(media.id);
        }
        if (latest?.sourceKey) {
          await this.removeSourceObject(media.id, latest.sourceKey);
        }
      }
      throw error;
    }
  }

  private async processImage(
    mediaId: string,
    propertyId: string,
    sourceKey: string,
  ): Promise<void> {
    const media = await this.prisma.propertyMedia.findUnique({
      where: { id: mediaId },
      select: { contentType: true, sizeBytes: true },
    });
    if (!media) return;

    const sourceMetadata =
      await this.storage.getPrivateObjectMetadata(sourceKey);
    if (
      !sourceMetadata ||
      sourceMetadata.contentLength !== media.sizeBytes ||
      sourceMetadata.contentLength === undefined ||
      sourceMetadata.contentLength > PROPERTY_MEDIA_MAX_BYTES ||
      sourceMetadata.contentType !== media.contentType ||
      !isAllowedContentType(media.contentType)
    ) {
      await this.failAndRemoveSource(mediaId, sourceKey);
      return;
    }

    const source = await this.storage.getPrivateObject(sourceKey);
    if (
      source.length !== media.sizeBytes ||
      source.length > PROPERTY_MEDIA_MAX_BYTES
    ) {
      await this.failAndRemoveSource(mediaId, sourceKey);
      return;
    }

    let inputMetadata: sharp.Metadata;
    try {
      inputMetadata = await sharp(source, {
        limitInputPixels: maxImagePixels,
        animated: false,
      }).metadata();
    } catch {
      await this.failAndRemoveSource(mediaId, sourceKey);
      return;
    }
    if (
      !inputMetadata.format ||
      !allowedImageFormats.has(inputMetadata.format) ||
      !inputMetadata.width ||
      !inputMetadata.height ||
      inputMetadata.width * inputMetadata.height > maxImagePixels
    ) {
      await this.failAndRemoveSource(mediaId, sourceKey);
      return;
    }

    let output: Buffer;
    let width: number;
    let height: number;
    try {
      const processed = await sharp(source, {
        limitInputPixels: maxImagePixels,
        animated: false,
      })
        .rotate()
        .resize(maxImageDimension, maxImageDimension, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      output = processed.data;
      width = processed.info.width;
      height = processed.info.height;
    } catch {
      await this.failAndRemoveSource(mediaId, sourceKey);
      return;
    }

    const imageHash = await computeImageDHash(output);
    const storageKey = `properties/${propertyId}/media/${mediaId}.webp`;
    await this.storage.putPrivateObject(storageKey, output, 'image/webp');
    const updated = await this.prisma.propertyMedia.updateMany({
      where: { id: mediaId, status: PropertyMediaStatus.processing },
      data: {
        status: PropertyMediaStatus.ready,
        storageKey,
        width,
        height,
        imageHash,
      },
    });
    if (updated.count !== 1) {
      await this.storage.deletePrivateObject(storageKey);
      await this.storage.deletePrivateObject(sourceKey);
      return;
    }
    await this.removeSourceObject(mediaId, sourceKey);
  }

  private async failAndRemoveSource(
    mediaId: string,
    sourceKey: string,
  ): Promise<void> {
    await this.markFailed(mediaId);
    await this.removeSourceObject(mediaId, sourceKey);
  }

  private async markFailed(mediaId: string): Promise<void> {
    await this.prisma.propertyMedia.updateMany({
      where: { id: mediaId, status: PropertyMediaStatus.processing },
      data: { status: PropertyMediaStatus.failed },
    });
  }

  private async removeSourceObject(
    mediaId: string,
    sourceKey: string,
  ): Promise<void> {
    await this.storage.deletePrivateObject(sourceKey);
    await this.prisma.propertyMedia.updateMany({
      where: { id: mediaId, sourceKey },
      data: { sourceKey: null },
    });
  }
}

function isAllowedContentType(contentType: string): boolean {
  return PROPERTY_MEDIA_ALLOWED_TYPES.some(
    (allowed) => allowed === contentType,
  );
}
