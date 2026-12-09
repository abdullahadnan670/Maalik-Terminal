import {
  Controller,
  Get,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { Public } from '../modules/auth/auth.decorators';

@Controller('diagnostics')
@Public()
export class DiagnosticsController {
  @Get('sentry-test')
  sentryTest(): never {
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException();
    }

    if (!process.env.SENTRY_DSN) {
      throw new ServiceUnavailableException('Sentry DSN is not configured');
    }

    Sentry.captureException(
      new Error('Maalik Terminal P0-08 Sentry test error'),
    );
    throw new Error('Maalik Terminal P0-08 Sentry test error');
  }
}
