"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export function BackButton({ fallbackHref = "/" }: { fallbackHref?: string }) {
  const router = useRouter();
  const t = useTranslations("base");

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  }

  return (
    <button
      className="mb-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-brand hover:text-brand"
      onClick={handleBack}
      type="button"
    >
      <span aria-hidden="true" className="rtl:rotate-180">
        ←
      </span>
      {t("back")}
    </button>
  );
}
