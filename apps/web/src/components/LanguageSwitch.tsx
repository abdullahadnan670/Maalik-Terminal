"use client";

import { useTranslations } from "next-intl";

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("language");

  function switchLocale(locale: "en" | "ur") {
    document.cookie = `locale=${locale}; path=/; max-age=31536000`;
    window.location.reload();
  }

  return (
    <div className={compact ? "flex items-center gap-1" : "flex items-center gap-2"}>
      <button
        type="button"
        onClick={() => switchLocale("ur")}
        lang="ur"
        dir="rtl"
        className="min-h-11 rounded-full px-3 text-sm font-medium text-ink hover:text-brand"
        aria-label={t("urdu")}
      >
        اردو
      </button>
      {!compact && (
        <button
          type="button"
          onClick={() => switchLocale("en")}
          className="min-h-11 rounded-full px-3 text-sm font-medium text-ink hover:text-brand"
          aria-label={t("english")}
        >
          English
        </button>
      )}
    </div>
  );
}
