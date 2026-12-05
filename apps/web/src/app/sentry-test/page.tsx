"use client";

import * as Sentry from "@sentry/nextjs";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";

export default function SentryTestPage() {
  const t = useTranslations("base");

  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  function sendTestError() {
    Sentry.captureException(new Error("Maalik Terminal P0-08 web test error"));
    throw new Error("Maalik Terminal P0-08 web test error");
  }

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[1100px] items-center justify-center px-[clamp(16px,4vw,48px)]">
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-[clamp(26px,3.4vw,36px)] font-bold text-ink">{t("sentryTestTitle")}</h1>
        <p className="text-muted">{t("sentryTestDescription")}</p>
        <button
          type="button"
          onClick={sendTestError}
          className="min-h-11 rounded-xl bg-brand px-6 text-white"
        >
          {t("sentryTestAction")}
        </button>
      </div>
    </main>
  );
}
