import * as Sentry from "@sentry/nextjs";
import { scrubSentryValue } from "./src/lib/sentry";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment:
      process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    beforeSend(event) {
      return scrubSentryValue(event) as typeof event;
    },
  });
}
