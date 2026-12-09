import * as Sentry from '@sentry/nestjs';
const SENSITIVE_KEY =
  /authorization|cookie|password|secret|token|firebase|cnic|phone|email|address/i;
const PHONE_PATTERN = /\+92\d{10}|0\d{10}/g;
const CNIC_PATTERN = /\b\d{5}-\d{7}-\d\b/g;

export function scrubSentryValue(
  value: unknown,
  seen = new WeakSet<object>(),
  key?: string,
): unknown {
  if (key && SENSITIVE_KEY.test(key)) return '[REDACTED]';

  if (typeof value === 'string') {
    return value
      .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
      .replace(CNIC_PATTERN, '[REDACTED_CNIC]');
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    return value.map((item) => scrubSentryValue(item, seen));
  }

  if (value && typeof value === 'object') {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        scrubSentryValue(nested, seen, key),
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
