"use client";

import { useLocale, useTranslations } from "next-intl";

type LanguageSwitchProps = {
  compact?: boolean;
  onLocaleChange?: (locale: "en" | "ur") => void;
};

export function LanguageSwitch({ compact = false, onLocaleChange }: LanguageSwitchProps) {
  const t = useTranslations("language");
  const locale = useLocale();

  function switchLocale(locale: "en" | "ur") {
    if (onLocaleChange) {
      onLocaleChange(locale);
      return;
    }

    document.cookie = `locale=${locale}; path=/; max-age=31536000`;
    window.location.reload();
  }

  return (
    <div className={compact ? "flex items-center gap-1" : "flex items-center gap-2"}>
      {compact ? (
        <button
          type="button"
          onClick={() => switchLocale(locale === "ur" ? "en" : "ur")}
          lang={locale === "ur" ? "en" : "ur"}
          dir={locale === "ur" ? "ltr" : "rtl"}
          className="min-h-11 rounded-full px-3 text-sm font-medium text-ink hover:text-brand"
          aria-label={locale === "ur" ? t("english") : t("urdu")}
        >
          {locale === "ur" ? "English" : "اردو"}
        </button>
      ) : (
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
      )}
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
