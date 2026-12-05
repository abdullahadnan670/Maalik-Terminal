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
});
