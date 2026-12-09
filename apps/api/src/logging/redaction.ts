const SENSITIVE_KEYS =
  /authorization|cookie|password|secret|token|firebase|cnic|phone|email|address/i;
const PHONE_PATTERN = /\+92\d{10}|0\d{10}/g;
const CNIC_PATTERN = /\b\d{5}-\d{7}-\d\b/g;

export function redactValue(
  value: unknown,
  seen = new WeakSet<object>(),
  key?: string,
): unknown {
  if (key && SENSITIVE_KEYS.test(key)) {
    return '[REDACTED]';
  }

  if (typeof value === 'string') {
    return value
      .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
      .replace(CNIC_PATTERN, '[REDACTED_CNIC]');
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    return value.map((item) => redactValue(item, seen));
  }

  if (value && typeof value === 'object') {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        redactValue(nested, seen, key),
      ]),
    );
  }

  return value;
}
