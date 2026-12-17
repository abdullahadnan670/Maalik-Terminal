import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getApiUrl } from "@/lib/api-url";

type PageProps = {
  params: Promise<{ category: string; area: string }>;
};

type PublicProvider = {
  id: string;
  businessName: string;
  bio: string | null;
  serviceAreas: string[];
  ratingAvg: number;
  ratingCount: number;
};

function formatAreaLabel(slug: string): string {
  return decodeURIComponent(slug)
    .split("-")
    .map((part) => (part.length <= 2 ? part.toUpperCase() : part[0]!.toUpperCase() + part.slice(1)))
    .join(" ");
}

function formatCategoryLabel(slug: string): string {
  return decodeURIComponent(slug)
    .split("-")
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category, area } = await params;
  const catLabel = formatCategoryLabel(category);
  const areaLabel = formatAreaLabel(area);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  return {
    title: `${catLabel} in ${areaLabel}, Islamabad | Verified Home Services`,
    description: `Compare quotes and book verified ${catLabel.toLowerCase()} professionals in ${areaLabel}, Islamabad and Rawalpindi.`,
    alternates: { canonical: `${siteUrl}/services/${category}/${area}` },
  };
}

export default async function ServiceCategoryAreaSeoPage({ params }: PageProps) {
  const { category, area } = await params;
  const t = await getTranslations("providers");
  const catLabel = formatCategoryLabel(category);
  const areaLabel = formatAreaLabel(area);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  let providers: PublicProvider[] = [];
  try {
    const res = await fetch(
      getApiUrl(
        `/providers/public?category=${encodeURIComponent(category)}&area=${encodeURIComponent(areaLabel)}`,
      ),
      { cache: "no-store" },
    );
    if (res.ok) {
      const data = (await res.json()) as { items: PublicProvider[] };
      providers = data.items;
    }
  } catch {
    // Graceful SSR fallback when API is offline during static checks
  }

  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${catLabel} in ${areaLabel}`,
    areaServed: { "@type": "Place", name: `${areaLabel}, Islamabad` },
    url: `${siteUrl}/services/${category}/${area}`,
  }).replace(/</g, "\\u003c");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <SiteHeader />
      <main className="mx-auto flex min-h-[60vh] w-full max-w-[1100px] flex-col gap-6 px-[clamp(16px,4vw,48px)] py-[clamp(32px,5vw,56px)]">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-ink">
              {catLabel} — {areaLabel}
            </h1>
            <p className="mt-1 text-body">{t("directoryDescription")}</p>
          </div>
          <Link
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white"
            href={`/services/request?category=${encodeURIComponent(category)}&area=${encodeURIComponent(areaLabel)}`}
          >
            {t("requestCta")}
          </Link>
        </header>

        {providers.length === 0 ? (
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
                  <span className="rounded-full bg-verified-soft px-2.5 py-0.5 text-xs font-semibold text-verified">
                    {t("verifiedBadge")}
                  </span>
                </div>
                {provider.bio && <p className="text-sm text-body">{provider.bio}</p>}
                <p className="text-xs text-muted">{provider.serviceAreas.join(" · ")}</p>
              </article>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
