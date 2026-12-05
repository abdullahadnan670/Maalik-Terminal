"use client";

import { NextIntlClientProvider } from "next-intl";
import { useEffect } from "react";

type Props = {
  locale: "en" | "ur";
  messages: Record<string, unknown>;
  children: React.ReactNode;
};

export function LocaleProvider({ locale, messages, children }: Props) {
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ur" ? "rtl" : "ltr";
  }, [locale]);

  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Karachi">
      {children}
    </NextIntlClientProvider>
  );
}
