import 'reflect-metadata';
import { validateEnvironment } from './environment';

describe('validateEnvironment', () => {
  it('accepts a valid environment', () => {
    const environment = validateEnvironment({
      NODE_ENV: 'test',
      API_PORT: '3001',
      CORS_ORIGINS: 'http://localhost:3000',
      DATABASE_URL:
        'postgresql://maalik:maalik_dev_password@localhost:5433/maalik',
      REDIS_URL: 'redis://localhost:6379',
      THROTTLE_LIMIT: '100',
      THROTTLE_TTL_SECONDS: '60',
    });

    expect(environment.API_PORT).toBe(3001);
  });

  it('fails startup on invalid environment values', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'invalid',
        API_PORT: 'not-a-port',
        CORS_ORIGINS: '',
        DATABASE_URL: '',
        REDIS_URL: '',
        THROTTLE_LIMIT: '0',
        THROTTLE_TTL_SECONDS: '0',
      }),
    ).toThrow(/Invalid environment configuration/);
  });

  it('requires complete S3 credentials when object storage is configured', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'test',
        CORS_ORIGINS: 'http://localhost:3000',
        DATABASE_URL:
          'postgresql://maalik:maalik_dev_password@localhost:5433/maalik',
        REDIS_URL: 'redis://localhost:6379',
        S3_ENDPOINT: 'http://localhost:9000',
      }),
    ).toThrow(
      /S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, and S3_BUCKET_PRIVATE/,
    );
  });

  it('accepts a complete local S3-compatible storage configuration', () => {
    const environment = validateEnvironment({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      DATABASE_URL:
        'postgresql://maalik:maalik_dev_password@localhost:5433/maalik',
      REDIS_URL: 'redis://localhost:6379',
      S3_ENDPOINT: 'http://localhost:9000',
      S3_PUBLIC_ENDPOINT: 'http://localhost:9000',
      S3_ACCESS_KEY: 'minio',
      S3_SECRET_KEY: 'minio-secret',
      S3_BUCKET_PRIVATE: 'private-media',
    });

    expect(environment.S3_BUCKET_PRIVATE).toBe('private-media');
  });
});
