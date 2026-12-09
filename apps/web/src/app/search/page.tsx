"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { SearchCard } from "@/components/SearchCard";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MapView } from "@/components/MapView";

export default function SearchPage() {
  const t = useTranslations("base");
  const searchParams = useSearchParams();
  const selectedFilters = Array.from(searchParams.entries())
    .map(([key, value]) => `${key}: ${value}`)
    .join(" · ");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[60vh] max-w-[1100px] flex-col gap-6 px-[clamp(16px,4vw,48px)] py-[clamp(40px,6vw,72px)]">
        <div className="flex flex-col gap-2">
          <h1 className="text-[clamp(34px,5.2vw,58px)] font-bold tracking-tight text-ink">
            {t("searchFallbackTitle")}
          </h1>
          <p className="text-body">{t("searchFallbackDescription")}</p>
        </div>
        <SearchCard />
        {selectedFilters && (
          <div className="rounded-[20px] border border-line bg-surface p-5">
            <div className="text-sm font-semibold text-muted">{t("searchFilters")}</div>
            <p className="mt-1 text-ink">{selectedFilters}</p>
          </div>
        )}
        <MapView className="h-[360px]" />
      </main>
      <SiteFooter />
    </>
  );
}
