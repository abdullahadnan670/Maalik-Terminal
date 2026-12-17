"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { getApiUrl } from "@/lib/api-url";

type ServiceCategory = {
  id: string;
  slug: string;
  nameEn: string;
  nameUr: string;
};

type PublicProvider = {
  id: string;
  businessName: string;
  categories: string[];
  bio: string | null;
  serviceAreas: string[];
  verificationStatus: string;
  ratingAvg: number;
  ratingCount: number;
};

export function ServicesDirectory() {
  const t = useTranslations("providers");
  const locale = useLocale();
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [providers, setProviders] = useState<PublicProvider[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadCategories() {
      try {
        const res = await fetch(getApiUrl("/service-categories"));
        if (res.ok && !cancelled) {
          setCategories((await res.json()) as ServiceCategory[]);
        }
      } catch {
        // Non-blocking
      }
    }
    void loadCategories();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadProviders() {
      try {
        const qs = selectedCategory ? `?category=${encodeURIComponent(selectedCategory)}` : "";
        const res = await fetch(getApiUrl(`/providers/public${qs}`));
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { items: PublicProvider[] };
          setProviders(data.items);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadProviders();
    return () => {
      cancelled = true;
    };
  }, [selectedCategory]);

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t("directoryTitle")}</h1>
          <p className="mt-1 text-body">{t("directoryDescription")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white"
            href="/services/request"
          >
            {t("requestCta")}
          </Link>
          <Link
            className="inline-flex min-h-11 items-center rounded-xl border border-line px-5 text-sm font-semibold text-ink"
            href="/providers/join"
          >
            {t("joinCta")}
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
            selectedCategory === "" ? "bg-ink text-white" : "border border-line bg-white text-ink"
          }`}
          onClick={() => {
            setLoading(true);
            setSelectedCategory("");
          }}
          type="button"
        >
          {t("allCategories")}
        </button>
        {categories.map((cat) => (
          <button
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
              selectedCategory === cat.slug
                ? "bg-ink text-white"
                : "border border-line bg-white text-ink"
            }`}
            key={cat.slug}
            onClick={() => {
              setLoading(true);
              setSelectedCategory(cat.slug);
            }}
            type="button"
          >
            {locale === "ur" ? cat.nameUr : cat.nameEn}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-muted" role="status">
          {t("loading")}
        </p>
      ) : providers.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-muted">
          {t("emptyDirectory")}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((provider) => (
            <article
              className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-5"
              key={provider.id}
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-semibold text-ink">{provider.businessName}</h2>
                {provider.verificationStatus === "verified" && (
                  <span className="rounded-full bg-verified-soft px-2.5 py-0.5 text-xs font-semibold text-verified">
                    {t("verifiedBadge")}
                  </span>
                )}
              </div>
              {provider.bio && <p className="text-sm text-body">{provider.bio}</p>}
              <p className="text-xs text-muted">{provider.serviceAreas.join(" · ")}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
