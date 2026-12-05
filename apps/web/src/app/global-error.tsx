"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { useTranslations } from "next-intl";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("base");

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <h1 className="text-2xl font-bold">{t("errorTitle")}</h1>
            <p className="text-muted">{t("errorDescription")}</p>
            <button
              type="button"
              onClick={reset}
              className="min-h-11 rounded-xl bg-brand px-6 text-white"
            >
              {t("retry")}
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
