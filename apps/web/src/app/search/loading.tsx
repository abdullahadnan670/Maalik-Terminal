"use client";

import { useTranslations } from "next-intl";

export default function SearchLoading() {
  const t = useTranslations("base");
  return (
    <main className="mx-auto max-w-[1100px] px-[clamp(16px,4vw,48px)] py-12">
      <div role="status" className="h-16 animate-pulse rounded-[24px] bg-surface">
        <span className="sr-only">{t("loading")}</span>
      </div>
    </main>
  );
}
