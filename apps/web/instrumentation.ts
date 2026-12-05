import * as Sentry from "@sentry/nextjs";
import { scrubSentryValue } from "./src/lib/sentry";

export function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    beforeSend(event) {
      return scrubSentryValue(event) as typeof event;
    },
  });
}
