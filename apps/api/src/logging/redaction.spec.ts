import { redactValue } from './redaction';

describe('redactValue', () => {
  it('redacts credentials, phones, CNIC values and nested sensitive keys', () => {
    const result = redactValue({
      authorization: 'Bearer secret',
      phone: '+923001234567',
      bio: 'CNIC 12345-1234567-1',
      nested: { firebaseToken: 'abc', safe: 'visible' },
    });

    expect(result).toEqual({
      authorization: '[REDACTED]',
      phone: '[REDACTED]',
      bio: 'CNIC [REDACTED_CNIC]',
      nested: { firebaseToken: '[REDACTED]', safe: 'visible' },
    });
  });

  it('does not over-redact ordinary numbers and handles circular objects', () => {
    const circular: { name: string; self?: unknown } = { name: 'safe' };
    circular.self = circular;

    expect(
      redactValue({
        epoch: 1700000000000,
        pricePkr: 1500000000,
        requestId: 'REQ-123',
        circular,
      }),
    ).toEqual({
      epoch: 1700000000000,
      pricePkr: 1500000000,
      requestId: 'REQ-123',
      circular: { name: 'safe', self: '[CIRCULAR]' },
    });
  });
});
