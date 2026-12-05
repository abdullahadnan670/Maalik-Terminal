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
      phone: '[REDACTED_PHONE]',
      message: 'CNIC [REDACTED_CNIC]',
      safe: 'visible',
    });
  });
});
