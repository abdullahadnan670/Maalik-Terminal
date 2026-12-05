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
      phone: '[REDACTED_PHONE]',
      bio: 'CNIC [REDACTED_CNIC]',
      nested: { firebaseToken: '[REDACTED]', safe: 'visible' },
    });
  });
});
