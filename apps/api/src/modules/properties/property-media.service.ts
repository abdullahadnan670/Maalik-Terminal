import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { PropertyMediaStatus, Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { S3StorageService } from '../storage/storage.service';
import { CreatePropertyMediaDto } from './create-property-media.dto';
import {
  PROPERTY_MEDIA_ALLOWED_TYPES,
  PROPERTY_MEDIA_MAX_BYTES,
  PROPERTY_MEDIA_MAX_COUNT,
  PROPERTY_MEDIA_QUEUE,
  PropertyMediaJob,
} from './property-media.constants';
import { ReorderPropertyMediaDto } from './reorder-property-media.dto';

const allowedContentTypes: ReadonlySet<string> = new Set(
  PROPERTY_MEDIA_ALLOWED_TYPES,
);

@Injectable()
export class PropertyMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
    @InjectQueue(PROPERTY_MEDIA_QUEUE)
    private readonly queue: Queue<PropertyMediaJob>,
  ) {}

  async list(ownerUserId: string, propertyId: string) {
    await this.requireOwnedProperty(ownerUserId, propertyId);
    const media = await this.prisma.propertyMedia.findMany({
      where: { propertyId },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        contentType: true,
        sizeBytes: true,
        status: true,
        order: true,
        width: true,
        height: true,
        storageKey: true,
      },
    });
    return Promise.all(
      media.map(async (item) => ({
        id: item.id,
        contentType: item.contentType,
        sizeBytes: item.sizeBytes,
        status: item.status,
        order: item.order,
        width: item.width,
        height: item.height,
        url:
          item.status === PropertyMediaStatus.ready && item.storageKey
            ? await this.storage.getPrivateObjectUrl(item.storageKey)
            : null,
      })),
    );
  }

  async createUpload(
    ownerUserId: string,
    propertyId: string,
    dto: CreatePropertyMediaDto,
  ) {
    await this.requireOwnedProperty(ownerUserId, propertyId);
    const [count, existingOrder] = await Promise.all([
      this.prisma.propertyMedia.count({ where: { propertyId } }),
      this.prisma.propertyMedia.findFirst({
        where: { propertyId, order: dto.order },
        select: { id: true },
      }),
    ]);
    if (count >= PROPERTY_MEDIA_MAX_COUNT) {
      throw new ConflictException('A property can have at most 15 images');
    }
    if (existingOrder) {
      throw new ConflictException('That image position is already in use');
    }

    const id = randomUUID();
    const sourceKey = `properties/${propertyId}/uploads/${id}`;
    const uploadUrl = await this.storage.createPrivateUploadUrl(
      sourceKey,
      dto.contentType,
      dto.sizeBytes,
    );
    try {
      await this.prisma.$transaction(
        async (transaction) => {
          const count = await transaction.propertyMedia.count({
            where: { propertyId },
          });
          if (count >= PROPERTY_MEDIA_MAX_COUNT) {
            throw new ConflictException(
              'A property can have at most 15 images',
            );
          }

          const existingOrder = await transaction.propertyMedia.findFirst({
            where: { propertyId, order: dto.order },
            select: { id: true },
          });
          if (existingOrder) {
            throw new ConflictException(
              'That image position is already in use',
            );
          }

          await transaction.propertyMedia.create({
            data: {
              id,
              propertyId,
              sourceKey,
              contentType: dto.contentType,
              sizeBytes: dto.sizeBytes,
              order: dto.order,
              status: PropertyMediaStatus.uploading,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof ConflictException ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2002' || error.code === 'P2034'))
      ) {
        throw error instanceof ConflictException
          ? error
          : new ConflictException(
              'Property images changed; reload and try again',
            );
      }
      throw error;
    }

    return {
      mediaId: id,
      uploadUrl,
      expiresInSeconds: 300,
      headers: { 'Content-Type': dto.contentType },
    };
  }

  async completeUpload(
    ownerUserId: string,
    propertyId: string,
    mediaId: string,
  ) {
    await this.requireOwnedProperty(ownerUserId, propertyId);
    const media = await this.prisma.propertyMedia.findFirst({
      where: { id: mediaId, propertyId },
    });
    if (!media) throw new NotFoundException('Property media not found');
    if (media.status !== PropertyMediaStatus.uploading || !media.sourceKey) {
      throw new ConflictException('This upload cannot be completed');
    }

    const metadata = await this.storage.getPrivateObjectMetadata(
      media.sourceKey,
    );
    if (!metadata) {
      throw new BadRequestException('Upload the image before completing it');
    }
    if (
      metadata.contentLength === undefined ||
      metadata.contentLength !== media.sizeBytes ||
      metadata.contentLength > PROPERTY_MEDIA_MAX_BYTES ||
      metadata.contentType !== media.contentType ||
      !allowedContentTypes.has(media.contentType)
    ) {
      await this.prisma.propertyMedia.update({
        where: { id: media.id },
        data: { status: PropertyMediaStatus.failed },
      });
      throw new BadRequestException(
        'Uploaded image does not match the permitted size or content type',
      );
    }

    const changed = await this.prisma.propertyMedia.updateMany({
      where: {
        id: media.id,
        propertyId,
        status: PropertyMediaStatus.uploading,
      },
      data: { status: PropertyMediaStatus.processing },
    });
    if (changed.count !== 1) {
      throw new ConflictException('This upload is already being processed');
    }

    try {
      await this.queue.add(
        'process-image',
        { mediaId: media.id },
        {
          jobId: media.id,
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: 1000,
          removeOnFail: 1000,
        },
      );
    } catch (error) {
      await this.prisma.propertyMedia.updateMany({
        where: {
          id: media.id,
          status: PropertyMediaStatus.processing,
        },
        data: { status: PropertyMediaStatus.uploading },
      });
      throw error;
    }

    return { mediaId: media.id, status: PropertyMediaStatus.processing };
  }

  async delete(
    ownerUserId: string,
    propertyId: string,
    mediaId: string,
  ): Promise<void> {
    await this.requireOwnedProperty(ownerUserId, propertyId);
    const media = await this.prisma.propertyMedia.findFirst({
      where: { id: mediaId, propertyId },
      select: { id: true, sourceKey: true, storageKey: true },
    });
    if (!media) throw new NotFoundException('Property media not found');

    if (media.sourceKey) {
      await this.storage.deletePrivateObject(media.sourceKey);
    }
    if (media.storageKey) {
      await this.storage.deletePrivateObject(media.storageKey);
    }
    const deleted = await this.prisma.propertyMedia.deleteMany({
      where: { id: media.id, propertyId },
    });
    if (deleted.count !== 1) {
      throw new NotFoundException('Property media not found');
    }
  }

  async reorder(
    ownerUserId: string,
    propertyId: string,
    dto: ReorderPropertyMediaDto,
  ): Promise<void> {
    await this.requireOwnedProperty(ownerUserId, propertyId);
    const media = await this.prisma.propertyMedia.findMany({
      where: { propertyId },
      select: { id: true },
    });
    const requestedIds = new Set(dto.mediaIds);
    if (
      media.length !== dto.mediaIds.length ||
      media.some((item) => !requestedIds.has(item.id))
    ) {
      throw new BadRequestException(
        'Include each property image exactly once when reordering',
      );
    }

    try {
      await this.prisma.$transaction(
        async (transaction) => {
          await transaction.propertyMedia.updateMany({
            where: { propertyId },
            data: { order: { increment: PROPERTY_MEDIA_MAX_COUNT } },
          });
          await Promise.all(
            dto.mediaIds.map((id, order) =>
              transaction.propertyMedia.update({
                where: { id },
                data: { order },
              }),
            ),
          );
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Property images changed; reload and reorder again',
        );
      }
      throw error;
    }
  }

  private async requireOwnedProperty(ownerUserId: string, propertyId: string) {
    const property = await this.prisma.property.findFirst({
      where: { id: propertyId, ownerUserId, deletedAt: null },
      select: { id: true },
    });
    if (!property) throw new NotFoundException('Property not found');
    return property;
  }
}
