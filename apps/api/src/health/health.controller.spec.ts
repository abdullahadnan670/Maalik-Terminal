import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns a healthy status', () => {
    const result = new HealthController().getHealth();

    expect(result.status).toBe('ok');
    expect(result.timestamp).toBeDefined();
  });
});
