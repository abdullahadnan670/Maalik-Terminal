import { scrubSentryValue } from './sentry';

describe('Sentry PII scrubbing', () => {
  it('redacts credentials, phone numbers, and CNIC values', () => {
    expect(
      scrubSentryValue({
        authorization: 'Bearer secret',
        phone: '+923001234567',
        message: 'CNIC 12345-1234567-1',
        safe: 'visible',
      }),
    ).toEqual({
      authorization: '[REDACTED]',
      phone: '[REDACTED]',
      message: 'CNIC [REDACTED_CNIC]',
      safe: 'visible',
    });
  });

  it('handles circular values and does not redact ordinary numbers', () => {
    const circular: { name: string; self?: unknown } = { name: 'safe' };
    circular.self = circular;

    expect(
      scrubSentryValue({
        epoch: 1700000000000,
        circular,
      }),
    ).toEqual({
      epoch: 1700000000000,
      circular: { name: 'safe', self: '[CIRCULAR]' },
    });
  });
});
