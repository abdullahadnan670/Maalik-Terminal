"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { getApiUrl } from "@/lib/api-url";

type SectorInsight = {
  areaId: string;
  areaName: string;
  slug: string;
  city: string;
  listingCount: number;
  avgPricePerMarlaPkr: number;
  minPricePerMarlaPkr: number;
  maxPricePerMarlaPkr: number;
};

function formatPkr(val: number): string {
  return `PKR ${new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(val)}`;
}

export function PriceInsightsClient() {
  const t = useTranslations("insights");
  const [sectors, setSectors] = useState<SectorInsight[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(getApiUrl("/insights/prices"));
        if (res.ok && !cancelled) {
          setSectors((await res.json()) as SectorInsight[]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const maxAvg = sectors.reduce((max, s) => Math.max(max, s.avgPricePerMarlaPkr), 1);

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-body">{t("description")}</p>
      </header>

      {loading ? (
        <p className="text-muted" role="status">
          {t("loading")}
        </p>
      ) : sectors.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-muted">{t("empty")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {sectors.map((sector) => {
            const widthPct = Math.max(8, Math.round((sector.avgPricePerMarlaPkr / maxAvg) * 100));
            return (
              <article className="rounded-2xl border border-line bg-white p-5" key={sector.areaId}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold text-ink">
                    {sector.areaName}, {sector.city}
                  </h2>
                  <p className="text-sm font-bold text-brand">
                    {formatPkr(sector.avgPricePerMarlaPkr)} / {t("marla")}
                  </p>
                </div>
                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${widthPct}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {t("listingsCount", { count: sector.listingCount })} · {t("range")}:{" "}
                  {formatPkr(sector.minPricePerMarlaPkr)} – {formatPkr(sector.maxPricePerMarlaPkr)}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
