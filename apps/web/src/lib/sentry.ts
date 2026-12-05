const SENSITIVE_KEY = /authorization|cookie|password|secret|token|firebase|email/i;

export function scrubSentryValue(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/(?:\+92|0)?[1-9]\d{9}/g, "[REDACTED_PHONE]")
      .replace(/\b\d{5}-\d{7}-\d\b/g, "[REDACTED_CNIC]");
  }

  if (Array.isArray(value)) {
    return value.map(scrubSentryValue);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        SENSITIVE_KEY.test(key) ? "[REDACTED]" : scrubSentryValue(nested),
      ]),
    );
  }

  return value;
}
