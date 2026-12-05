const SENSITIVE_KEYS =
  /authorization|cookie|password|secret|token|firebase|cnic/i;
const PHONE_PATTERN = /(?:\+92|0)?[1-9]\d{9}/g;
const CNIC_PATTERN = /\b\d{5}-\d{7}-\d\b/g;

export function redactValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
      .replace(CNIC_PATTERN, '[REDACTED_CNIC]');
  }

  if (Array.isArray(value)) {
    return value.map(redactValue);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        SENSITIVE_KEYS.test(key) ? '[REDACTED]' : redactValue(nested),
      ]),
    );
  }

  return value;
}
