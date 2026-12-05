"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <h1 className="text-2xl font-bold">Something went wrong</h1>
            <button
              type="button"
              onClick={reset}
              className="min-h-11 rounded-xl bg-brand px-6 text-white"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
