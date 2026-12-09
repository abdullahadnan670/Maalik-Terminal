import { PropertyMediaStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import type { Job } from 'bullmq';
import sharp from 'sharp';
import type { PrismaService } from '../../database/prisma.service';
import type { S3StorageService } from '../storage/storage.service';
import {
  PROPERTY_MEDIA_MAX_BYTES,
  PropertyMediaJob,
} from './property-media.constants';
import { PropertyMediaProcessor } from './property-media.processor';

describe('PropertyMediaProcessor', () => {
  const media = {
    id: 'media-1',
    propertyId: 'property-1',
    sourceKey: 'properties/property-1/uploads/media-1',
    storageKey: null,
    contentType: 'image/jpeg',
    sizeBytes: 1024,
    status: PropertyMediaStatus.processing,
    order: 0,
    width: null,
    height: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const prisma = {
    propertyMedia: {
      findUnique: jest.fn<
        Promise<unknown>,
        [Prisma.PropertyMediaFindUniqueArgs]
      >(),
      updateMany: jest.fn<
        Promise<{ count: number }>,
        [Prisma.PropertyMediaUpdateManyArgs]
      >(),
    },
  };
  const storage = {
    deletePrivateObject: jest.fn(),
    getPrivateObject: jest.fn(),
    getPrivateObjectMetadata: jest.fn(),
    putPrivateObject: jest.fn(),
  };
  const processor = new PropertyMediaProcessor(
    prisma as unknown as PrismaService,
    storage as unknown as S3StorageService,
  );
  const job = {
    data: { mediaId: media.id },
    attemptsMade: 0,
    opts: { attempts: 3 },
  } as Job<PropertyMediaJob>;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.propertyMedia.findUnique.mockResolvedValue(media);
    prisma.propertyMedia.updateMany.mockResolvedValue({ count: 1 });
    storage.getPrivateObjectMetadata.mockResolvedValue({
      contentLength: media.sizeBytes,
      contentType: media.contentType,
    });
    storage.deletePrivateObject.mockResolvedValue(undefined);
  });

  it('rejects a non-image object and removes its temporary upload', async () => {
    const source = Buffer.from('not an image');
    prisma.propertyMedia.findUnique.mockResolvedValue({
      ...media,
      sizeBytes: source.length,
    });
    storage.getPrivateObjectMetadata.mockResolvedValue({
      contentLength: source.length,
      contentType: media.contentType,
    });
    storage.getPrivateObject.mockResolvedValue(source);

    await processor.process(job);

    expect(prisma.propertyMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: PropertyMediaStatus.failed },
      }),
    );
    expect(storage.deletePrivateObject).toHaveBeenCalledWith(media.sourceKey);
    expect(storage.putPrivateObject).not.toHaveBeenCalled();
  });

  it('rejects objects larger than the maximum before downloading them', async () => {
    storage.getPrivateObjectMetadata.mockResolvedValue({
      contentLength: PROPERTY_MEDIA_MAX_BYTES + 1,
      contentType: media.contentType,
    });

    await processor.process(job);

    expect(storage.getPrivateObject).not.toHaveBeenCalled();
    expect(prisma.propertyMedia.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: PropertyMediaStatus.failed },
      }),
    );
  });

  it('resizes valid images, converts them to WebP, and strips metadata', async () => {
    const source = await sharp({
      create: {
        width: 3000,
        height: 1000,
        channels: 3,
        background: { r: 100, g: 120, b: 140 },
      },
    })
      .jpeg()
      .withMetadata()
      .toBuffer();
    prisma.propertyMedia.findUnique.mockResolvedValue({
      ...media,
      sizeBytes: source.length,
    });
    storage.getPrivateObjectMetadata.mockResolvedValue({
      contentLength: source.length,
      contentType: media.contentType,
    });
    storage.getPrivateObject.mockResolvedValue(source);
    let output: Buffer | undefined;
    storage.putPrivateObject.mockImplementation(
      (_key: string, image: Buffer) => {
        output = image;
        return Promise.resolve();
      },
    );

    await processor.process(job);

    expect(output).toBeDefined();
    if (!output) throw new Error('Processor did not store an output image');
    const outputMetadata = await sharp(output).metadata();
    expect(outputMetadata.format).toBe('webp');
    expect(outputMetadata.width).toBeLessThanOrEqual(2048);
    expect(outputMetadata.height).toBeLessThanOrEqual(2048);
    expect(outputMetadata.exif).toBeUndefined();
    expect(storage.putPrivateObject).toHaveBeenCalledWith(
      `properties/${media.propertyId}/media/${media.id}.webp`,
      output,
      'image/webp',
    );
    const updateArgs = prisma.propertyMedia.updateMany.mock.calls.find(
      ([args]) => args.data?.status === PropertyMediaStatus.ready,
    )?.[0];
    expect(updateArgs?.data).toMatchObject({
      status: PropertyMediaStatus.ready,
      storageKey: `properties/${media.propertyId}/media/${media.id}.webp`,
    });
  });
});
