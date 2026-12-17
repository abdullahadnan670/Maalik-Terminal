import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type StorageConfiguration = {
  client: S3Client;
  publicClient: S3Client;
  bucket: string;
  bucketReady: boolean;
};

export type StorageObjectMetadata = {
  contentLength: number | undefined;
  contentType: string | undefined;
};

@Injectable()
export class S3StorageService implements OnModuleDestroy {
  private storageConfiguration?: StorageConfiguration;

  constructor(private readonly config: ConfigService) {}

  onModuleDestroy(): void {
    this.storageConfiguration?.client.destroy();
    this.storageConfiguration?.publicClient.destroy();
  }

  async putPrivateObject(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void> {
    const configuration = this.getStorageConfiguration();
    const { client, bucket } = configuration;
    await this.ensureBucket(client, bucket);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'private, max-age=3600',
      }),
    );
  }

  async getPrivateObjectUrl(
    key: string,
    expiresInSeconds = 900,
  ): Promise<string> {
    const configuration = this.getStorageConfiguration();
    const { client, publicClient, bucket } = configuration;
    await this.ensureBucket(client, bucket);
    return getSignedUrl(
      publicClient,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: expiresInSeconds },
    );
  }

  async createPrivateUploadUrl(
    key: string,
    contentType: string,
    contentLength: number,
  ): Promise<string> {
    const configuration = this.getStorageConfiguration();
    const { client, publicClient, bucket } = configuration;
    await this.ensureBucket(client, bucket);
    return getSignedUrl(
      publicClient,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: contentLength,
      }),
      { expiresIn: 300 },
    );
  }

  async getPrivateObjectMetadata(
    key: string,
  ): Promise<StorageObjectMetadata | null> {
    const { client, bucket } = this.getStorageConfiguration();
    try {
      const object = await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: key }),
      );
      return {
        contentLength: object.ContentLength,
        contentType: object.ContentType,
      };
    } catch (error) {
      if (isMissingObject(error)) return null;
      throw error;
    }
  }

  async getPrivateObject(key: string): Promise<Buffer> {
    const { client, bucket } = this.getStorageConfiguration();
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    if (!object.Body) {
      throw new ServiceUnavailableException('Stored object could not be read');
    }
    return Buffer.from(await object.Body.transformToByteArray());
  }

  async deletePrivateObject(key: string): Promise<void> {
    const { client, bucket } = this.getStorageConfiguration();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  private getStorageConfiguration(): StorageConfiguration {
    if (this.storageConfiguration) return this.storageConfiguration;

    const endpoint = this.config.get<string>('S3_ENDPOINT');
    const publicEndpoint =
      this.config.get<string>('S3_PUBLIC_ENDPOINT') ?? endpoint;
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY');
    const secretAccessKey = this.config.get<string>('S3_SECRET_KEY');
    const bucket = this.config.get<string>('S3_BUCKET_PRIVATE');
    if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
      throw new ServiceUnavailableException('Object storage is not configured');
    }

    this.storageConfiguration = {
      client: new S3Client({
        endpoint,
        region: this.config.get<string>('S3_REGION') ?? 'us-east-1',
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      }),
      publicClient: new S3Client({
        endpoint: publicEndpoint,
        region: this.config.get<string>('S3_REGION') ?? 'us-east-1',
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      }),
      bucket,
      bucketReady: false,
    };
    return this.storageConfiguration;
  }

  private async ensureBucket(client: S3Client, bucket: string): Promise<void> {
    const configuration = this.getStorageConfiguration();
    if (!configuration.bucketReady) {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
        configuration.bucketReady = true;
      } catch (error) {
        if (!isMissingBucket(error)) throw error;

        try {
          await client.send(new CreateBucketCommand({ Bucket: bucket }));
          configuration.bucketReady = true;
        } catch (createError) {
          if (!isAlreadyOwnedBucket(createError)) throw createError;
          configuration.bucketReady = true;
        }
      }
    }
  }
}

function isMissingBucket(error: unknown): boolean {
  const details = getErrorDetails(error);
  return details.name === 'NotFound' || details.statusCode === 404;
}

function isAlreadyOwnedBucket(error: unknown): boolean {
  return getErrorDetails(error).name === 'BucketAlreadyOwnedByYou';
}

function isMissingObject(error: unknown): boolean {
  const details = getErrorDetails(error);
  return (
    details.name === 'NotFound' ||
    details.name === 'NoSuchKey' ||
    details.statusCode === 404
  );
}

function getErrorDetails(error: unknown): {
  name?: string;
  statusCode?: number;
} {
  if (typeof error !== 'object' || error === null) return {};

  const record = error as Record<string, unknown>;
  const metadata =
    typeof record.$metadata === 'object' && record.$metadata !== null
      ? (record.$metadata as Record<string, unknown>)
      : undefined;
  return {
    name: typeof record.name === 'string' ? record.name : undefined,
    statusCode:
      typeof metadata?.httpStatusCode === 'number'
        ? metadata.httpStatusCode
        : undefined,
  };
}
