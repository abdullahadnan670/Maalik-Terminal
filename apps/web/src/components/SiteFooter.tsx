import { useTranslations } from "next-intl";
import { LanguageSwitch } from "./LanguageSwitch";

export function SiteFooter() {
  const brand = useTranslations();
  const t = useTranslations("footer");

  return (
    <footer className="mt-auto border-t border-line px-[clamp(16px,4vw,48px)] py-7">
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <div className="font-bold text-ink">
          {brand("brand")} · {t("location")}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <a className="min-h-11 py-3" href="/about">
            {t("about")}
          </a>
          <a className="min-h-11 py-3" href="/contact">
            {t("contact")}
          </a>
          <a className="min-h-11 py-3" href="/terms">
            {t("terms")}
          </a>
          <a className="min-h-11 py-3" href="/privacy">
            {t("privacy")}
          </a>
          <LanguageSwitch compact />
        </div>
      </div>
    </footer>
  );
}
