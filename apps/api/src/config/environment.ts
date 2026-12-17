import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @IsInt()
  @Min(1)
  @Type(() => Number)
  API_PORT = 3001;

  @IsString()
  CORS_ORIGINS = 'http://localhost:3000';

  @IsString()
  DATABASE_URL =
    'postgresql://maalik:maalik_dev_password@localhost:5433/maalik';

  @IsUrl({ protocols: ['redis', 'rediss'], require_tld: false })
  REDIS_URL = 'redis://localhost:6379';

  @IsInt()
  @Min(1)
  @Type(() => Number)
  THROTTLE_LIMIT = 100;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  THROTTLE_TTL_SECONDS = 60;

  @IsOptional()
  @IsString()
  SENTRY_DSN?: string;

  @IsOptional()
  @IsString()
  SENTRY_ENVIRONMENT?: string;

  @IsOptional()
  @IsString()
  FIREBASE_PROJECT_ID?: string;

  @IsOptional()
  @IsString()
  FIREBASE_AUTH_EMULATOR_HOST?: string;

  @IsOptional()
  @IsString()
  GOOGLE_APPLICATION_CREDENTIALS?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_tld: false })
  S3_ENDPOINT?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_tld: false })
  S3_PUBLIC_ENDPOINT?: string;

  @IsOptional()
  @IsString()
  S3_ACCESS_KEY?: string;

  @IsOptional()
  @IsString()
  S3_SECRET_KEY?: string;

  @IsOptional()
  @IsString()
  S3_REGION?: string;

  @IsOptional()
  @IsString()
  S3_BUCKET_PRIVATE?: string;

  @IsString()
  MAILPIT_SMTP_HOST = 'localhost';

  @IsInt()
  @Min(1)
  @Type(() => Number)
  MAILPIT_SMTP_PORT = 1025;

  @IsString()
  MAILPIT_SMTP_FROM = 'noreply@localhost';

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_tld: false })
  NEXT_PUBLIC_SITE_URL?: string;
}

export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const transformed = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(transformed, {
    whitelist: true,
    forbidUnknownValues: true,
  });

  if (
    typeof config.CORS_ORIGINS !== 'string' ||
    config.CORS_ORIGINS.trim() === ''
  ) {
    throw new Error(
      'Invalid environment configuration: CORS_ORIGINS must not be empty',
    );
  }
  if (
    typeof config.DATABASE_URL !== 'string' ||
    config.DATABASE_URL.trim() === ''
  ) {
    throw new Error(
      'Invalid environment configuration: DATABASE_URL must not be empty',
    );
  }
  if (typeof config.REDIS_URL !== 'string' || config.REDIS_URL.trim() === '') {
    throw new Error(
      'Invalid environment configuration: REDIS_URL must not be empty',
    );
  }

  const storageVariables = [
    'S3_ENDPOINT',
    'S3_ACCESS_KEY',
    'S3_SECRET_KEY',
    'S3_BUCKET_PRIVATE',
  ];
  const hasStorageConfiguration = storageVariables.some(
    (key) => typeof config[key] === 'string' && config[key] !== '',
  );
  if (
    hasStorageConfiguration &&
    storageVariables.some(
      (key) => typeof config[key] !== 'string' || config[key] === '',
    )
  ) {
    throw new Error(
      'Invalid environment configuration: S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, and S3_BUCKET_PRIVATE must be configured together',
    );
  }

  if (errors.length > 0) {
    const messages = errors
      .flatMap((error) => Object.values(error.constraints ?? {}))
      .join('; ');
    throw new Error(`Invalid environment configuration: ${messages}`);
  }

  return transformed;
}
