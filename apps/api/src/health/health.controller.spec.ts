import { HealthController } from './health.controller';
import { PrismaService } from '../database/prisma.service';

describe('HealthController', () => {
  it('returns a healthy status', async () => {
    const prisma = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    } as unknown as PrismaService;
    const result = await new HealthController(prisma).getHealth();

    expect(result.status).toBe('ok');
    expect(result.timestamp).toBeDefined();
  });
});
