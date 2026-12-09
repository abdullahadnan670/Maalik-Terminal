import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PropertyMediaStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';
import type { PrismaService } from '../../database/prisma.service';
import type { S3StorageService } from '../storage/storage.service';
import type { CreatePropertyMediaDto } from './create-property-media.dto';
import type { PropertyMediaJob } from './property-media.constants';
import { PropertyMediaService } from './property-media.service';

describe('PropertyMediaService', () => {
  const media = {
    id: 'media-1',
    propertyId: 'property-1',
    sourceKey: 'properties/property-1/uploads/media-1',
    storageKey: null,
    contentType: 'image/jpeg',
    sizeBytes: 1024,
    status: PropertyMediaStatus.uploading,
    order: 0,
    width: null,
    height: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const prisma = {
    property: {
      findFirst: jest.fn<Promise<unknown>, [Prisma.PropertyFindFirstArgs]>(),
    },
    propertyMedia: {
      count: jest.fn<Promise<number>, [Prisma.PropertyMediaCountArgs]>(),
      create: jest.fn<Promise<unknown>, [Prisma.PropertyMediaCreateArgs]>(),
      deleteMany: jest.fn<
        Promise<{ count: number }>,
        [Prisma.PropertyMediaDeleteManyArgs]
      >(),
      findFirst: jest.fn<
        Promise<unknown>,
        [Prisma.PropertyMediaFindFirstArgs]
      >(),
      findMany: jest.fn<
        Promise<unknown[]>,
        [Prisma.PropertyMediaFindManyArgs]
      >(),
      update: jest.fn<Promise<unknown>, [Prisma.PropertyMediaUpdateArgs]>(),
      updateMany: jest.fn<
        Promise<{ count: number }>,
        [Prisma.PropertyMediaUpdateManyArgs]
      >(),
    },
    $transaction: jest.fn(),
  };
  const transaction = {
    propertyMedia: {
      count: jest.fn<Promise<number>, [Prisma.PropertyMediaCountArgs]>(),
      create: jest.fn<Promise<unknown>, [Prisma.PropertyMediaCreateArgs]>(),
      findFirst: jest.fn<
        Promise<unknown>,
        [Prisma.PropertyMediaFindFirstArgs]
      >(),
      updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const storage = {
    createPrivateUploadUrl: jest.fn(),
    deletePrivateObject: jest.fn(),
    getPrivateObjectMetadata: jest.fn(),
    getPrivateObjectUrl: jest.fn(),
  };
  const queue = { add: jest.fn() };
  const service = new PropertyMediaService(
    prisma as unknown as PrismaService,
    storage as unknown as S3StorageService,
    queue as unknown as Queue<PropertyMediaJob>,
  );
  const upload: CreatePropertyMediaDto = {
    contentType: 'image/jpeg',
    sizeBytes: 1024,
    order: 0,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.property.findFirst.mockResolvedValue({ id: 'property-1' });
    prisma.propertyMedia.findFirst.mockResolvedValue(null);
    prisma.propertyMedia.update.mockResolvedValue(media);
    prisma.propertyMedia.updateMany.mockResolvedValue({ count: 1 });
    prisma.propertyMedia.deleteMany.mockResolvedValue({ count: 1 });
    prisma.propertyMedia.findMany.mockResolvedValue([]);
    transaction.propertyMedia.count.mockResolvedValue(0);
    transaction.propertyMedia.findFirst.mockResolvedValue(null);
    transaction.propertyMedia.create.mockResolvedValue(media);
    storage.createPrivateUploadUrl.mockResolvedValue('https://storage/upload');
    storage.getPrivateObjectMetadata.mockResolvedValue({
      contentLength: upload.sizeBytes,
      contentType: upload.contentType,
    });
    storage.deletePrivateObject.mockResolvedValue(undefined);
    queue.add.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof transaction) => Promise<void>) =>
        callback(transaction),
    );
  });

  it('creates a short-lived presigned upload for an owned property', async () => {
    const result = await service.createUpload('owner-1', 'property-1', upload);

    expect(result).toMatchObject({
      uploadUrl: 'https://storage/upload',
      expiresInSeconds: 300,
      headers: { 'Content-Type': 'image/jpeg' },
    });
    const createArgs = transaction.propertyMedia.create.mock.calls[0]?.[0];
    expect(createArgs?.data).toMatchObject({
      propertyId: 'property-1',
      status: PropertyMediaStatus.uploading,
    });
    expect(typeof createArgs?.data.sourceKey).toBe('string');
  });

  it('enforces image count and owner access before issuing upload URLs', async () => {
    prisma.propertyMedia.count.mockResolvedValue(15);
    await expect(
      service.createUpload('owner-1', 'property-1', upload),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(storage.createPrivateUploadUrl).not.toHaveBeenCalled();

    prisma.propertyMedia.count.mockResolvedValue(0);
    prisma.property.findFirst.mockResolvedValue(null);
    await expect(
      service.createUpload('owner-1', 'property-1', upload),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.createPrivateUploadUrl).not.toHaveBeenCalled();
  });

  it('queues an uploaded object only after its declared size and type match', async () => {
    prisma.propertyMedia.findFirst.mockResolvedValue(media);

    const result = await service.completeUpload(
      'owner-1',
      'property-1',
      'media-1',
    );

    expect(result).toEqual({
      mediaId: 'media-1',
      status: PropertyMediaStatus.processing,
    });
    expect(prisma.propertyMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: PropertyMediaStatus.processing },
      }),
    );
    expect(queue.add).toHaveBeenCalledWith(
      'process-image',
      { mediaId: 'media-1' },
      expect.objectContaining({ attempts: 3 }),
    );
  });

  it('rejects mismatched upload metadata and does not enqueue processing', async () => {
    prisma.propertyMedia.findFirst.mockResolvedValue(media);
    storage.getPrivateObjectMetadata.mockResolvedValue({
      contentLength: upload.sizeBytes + 1,
      contentType: upload.contentType,
    });

    await expect(
      service.completeUpload('owner-1', 'property-1', 'media-1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.propertyMedia.update).toHaveBeenCalledWith({
      where: { id: media.id },
      data: { status: PropertyMediaStatus.failed },
    });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('updates all image positions in one transaction', async () => {
    prisma.propertyMedia.findMany.mockResolvedValue([
      { id: 'media-1' },
      { id: 'media-2' },
    ]);

    await service.reorder('owner-1', 'property-1', {
      mediaIds: ['media-2', 'media-1'],
    });

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(transaction.propertyMedia.updateMany).toHaveBeenCalledWith({
      where: { propertyId: 'property-1' },
      data: { order: { increment: 15 } },
    });
    expect(transaction.propertyMedia.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'media-2' },
      data: { order: 0 },
    });
  });
});
