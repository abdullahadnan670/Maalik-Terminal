import { describe, expect, it } from "vitest";
import { scrubSentryValue } from "./sentry";

describe("scrubSentryValue", () => {
  it("redacts credentials and Pakistani PII", () => {
    expect(
      scrubSentryValue({
        password: "secret",
        phone: "+923001234567",
        body: "CNIC 12345-1234567-1",
      }),
    ).toEqual({
      password: "[REDACTED]",
      phone: "[REDACTED_PHONE]",
      body: "CNIC [REDACTED_CNIC]",
    });
  });
});
