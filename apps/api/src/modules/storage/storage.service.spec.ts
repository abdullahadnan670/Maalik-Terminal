import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageService } from './storage.service';

describe('S3StorageService', () => {
  it('reports missing storage configuration instead of using an implicit bucket', async () => {
    const service = new S3StorageService(new ConfigService({}));

    await expect(
      service.putPrivateObject(
        'avatars/user/image.webp',
        Buffer.from('image'),
        'image/webp',
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
