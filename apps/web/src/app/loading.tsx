"use client";

import { useTranslations } from "next-intl";

export default function Loading() {
  const t = useTranslations("base");

  return (
    <main className="flex min-h-[60vh] items-center justify-center" role="status">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-line border-t-brand" />
      <span className="sr-only">{t("loading")}</span>
    </main>
  );
}
