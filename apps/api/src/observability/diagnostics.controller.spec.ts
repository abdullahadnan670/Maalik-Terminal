import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DiagnosticsController } from './diagnostics.controller';

describe('DiagnosticsController', () => {
  it('rejects the test endpoint in production', () => {
    process.env.NODE_ENV = 'production';

    expect(() => new DiagnosticsController().sentryTest()).toThrow(
      NotFoundException,
    );
  });

  it('requires a configured Sentry DSN outside production', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.SENTRY_DSN;

    expect(() => new DiagnosticsController().sentryTest()).toThrow(
      ServiceUnavailableException,
    );
  });
});
