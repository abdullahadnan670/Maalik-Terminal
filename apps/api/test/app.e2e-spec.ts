/* eslint-disable @typescript-eslint/no-require-imports */
import { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';

jest.setTimeout(30000);

describe('P0-03 API (e2e)', () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.API_PORT = '3001';
    process.env.CORS_ORIGINS = 'http://localhost:3000';
    process.env.DATABASE_URL =
      'postgresql://maalik:maalik_dev_password@localhost:5433/maalik';
    process.env.REDIS_URL = 'redis://localhost:6379';
    process.env.THROTTLE_LIMIT = '100';
    process.env.THROTTLE_TTL_SECONDS = '60';

    const { createApplication } =
      require('../src/main') as typeof import('../src/main');
    app = await createApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves health and Swagger endpoints', async () => {
    const healthResponse = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    const body = healthResponse.body as { status: string };
    expect(body.status).toBe('ok');

    await request(app.getHttpServer()).get('/docs').expect(200);
  });

  it('allows the configured CORS origin and rejects another origin', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://localhost:3000')
      .expect('Access-Control-Allow-Origin', 'http://localhost:3000')
      .expect(200);

    await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'https://not-allowed.example')
      .expect(200)
      .expect((response) => {
        expect(response.headers['access-control-allow-origin']).toBeUndefined();
      });
  });

  it('adds Helmet security headers', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect(200);
  });

  it('rate limits excessive requests', async () => {
    let rateLimited = false;

    for (let requestNumber = 0; requestNumber < 110; requestNumber += 1) {
      const response = await request(app.getHttpServer()).get('/health');
      const responseStatus = (response as { status: number }).status;
      if (responseStatus === 429) {
        rateLimited = true;
        break;
      }
    }

    expect(rateLimited).toBe(true);
  });
});
