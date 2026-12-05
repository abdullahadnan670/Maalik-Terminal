"use client";

import { useTranslations } from "next-intl";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("base");

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[1100px] items-center justify-center px-[clamp(16px,4vw,48px)] text-center">
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-[clamp(26px,3.4vw,36px)] font-bold text-ink">{t("errorTitle")}</h1>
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
  );
}
