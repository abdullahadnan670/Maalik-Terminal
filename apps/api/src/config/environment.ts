import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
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

  @IsString()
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

  if (errors.length > 0) {
    const messages = errors
      .flatMap((error) => Object.values(error.constraints ?? {}))
      .join('; ');
    throw new Error(`Invalid environment configuration: ${messages}`);
  }

  return transformed;
}
