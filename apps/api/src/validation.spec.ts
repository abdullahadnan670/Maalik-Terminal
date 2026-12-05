import {
  ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { IsString } from 'class-validator';

class TestPayload {
  @IsString()
  name!: string;
}

describe('global ValidationPipe configuration', () => {
  const metadata: ArgumentMetadata = {
    type: 'body',
    metatype: TestPayload,
  };
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  it('accepts valid whitelisted fields', async () => {
    await expect(
      pipe.transform({ name: 'Maalik' }, metadata),
    ).resolves.toMatchObject({
      name: 'Maalik',
    });
  });

  it('rejects unknown fields', async () => {
    await expect(
      pipe.transform({ name: 'Maalik', unknownField: true }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
