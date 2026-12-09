"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect, useState } from "react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import enMessages from "../../messages/en.json";
import urMessages from "../../messages/ur.json";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<"en" | "ur">(() =>
    typeof document !== "undefined" && document.documentElement.lang === "ur" ? "ur" : "en",
  );
  const messages = locale === "ur" ? urMessages : enMessages;

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <GlobalErrorContent
        error={error}
        locale={locale}
        onLocaleChange={(nextLocale) => {
          document.cookie = `locale=${nextLocale}; path=/; max-age=31536000`;
          document.documentElement.lang = nextLocale;
          document.documentElement.dir = nextLocale === "ur" ? "rtl" : "ltr";
          setLocale(nextLocale);
        }}
        reset={reset}
      />
    </NextIntlClientProvider>
  );
}

function GlobalErrorContent({
  error,
  locale,
  onLocaleChange,
  reset,
}: {
  error: Error & { digest?: string };
  locale: "en" | "ur";
  onLocaleChange: (locale: "en" | "ur") => void;
  reset: () => void;
}) {
  const t = useTranslations("base");

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang={locale} dir={locale === "ur" ? "rtl" : "ltr"}>
      <body>
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="absolute right-4 top-4">
            <LanguageSwitch compact onLocaleChange={onLocaleChange} />
          </div>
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
