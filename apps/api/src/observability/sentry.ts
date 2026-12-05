import * as Sentry from '@sentry/nestjs';
import type { INestApplication } from '@nestjs/common';

const SENSITIVE_KEY =
  /authorization|cookie|password|secret|token|firebase|email/i;
const PHONE_PATTERN = /(?:\+92|0)?[1-9]\d{9}/g;
const CNIC_PATTERN = /\b\d{5}-\d{7}-\d\b/g;

export function scrubSentryValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
      .replace(CNIC_PATTERN, '[REDACTED_CNIC]');
  }

  if (Array.isArray(value)) {
    return value.map(scrubSentryValue);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        SENSITIVE_KEY.test(key) ? '[REDACTED]' : scrubSentryValue(nested),
      ]),
    );
  }

  return value;
}

export function initSentry(dsn: string | undefined, environment: string): void {
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment,
    beforeSend(event) {
      return scrubSentryValue(event) as typeof event;
    },
  });
}

export function setupNestSentryErrorHandler(app: INestApplication): void {
  if (process.env.SENTRY_DSN) {
    Sentry.setupExpressErrorHandler(app);
  }
}
