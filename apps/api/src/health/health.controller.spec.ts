import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PrismaService } from '../database/prisma.service';

describe('HealthController', () => {
  it('returns a healthy status', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ result: 1 }]),
    } as unknown as PrismaService;
    const result = await new HealthController(prisma).getHealth();

    expect(result.status).toBe('ok');
    expect(result.timestamp).toBeDefined();
  });

  it('returns 503 when the database is unavailable', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('database down')),
    } as unknown as PrismaService;

    await expect(
      new HealthController(prisma).getHealth(),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
