"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { SearchCard } from "@/components/SearchCard";
import { ServiceCard } from "@/components/ServiceCard";
import { ListingCard, Listing } from "@/components/ListingCard";
import { StepList } from "@/components/StepList";
import { TrustCard } from "@/components/TrustCard";
import { JoinCard } from "@/components/JoinCard";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

function FeaturedListings() {
  const t = useTranslations("listings");
  const [listings, setListings] = useState<Listing[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    process.env.NEXT_PUBLIC_API_URL ? "loading" : "ready",
  );

  useEffect(() => {
    const controller = new AbortController();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;

    if (!apiUrl) {
      return undefined;
    }

    fetch(`${apiUrl}/properties?featured=true&verified=true&limit=6`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Listings request failed");
        const data = await response.json();
        setListings(Array.isArray(data) ? data : (data.items ?? []));
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setStatus("error");
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="px-[clamp(16px,4vw,48px)] py-[clamp(32px,5vw,56px)]">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="m-0 text-[clamp(26px,3.4vw,36px)] font-bold tracking-tight">
            {t("title")}
          </h2>
          <a href="/search" className="min-h-11 py-2 text-[15px] font-semibold text-brand">
            {t("seeAll")}
          </a>
        </div>
        {status === "loading" && (
          <div
            role="status"
            aria-label={t("loading")}
            className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-[360px] animate-pulse rounded-[20px] border border-line bg-surface"
              />
            ))}
          </div>
        )}
        {status === "error" && (
          <div role="alert" className="rounded-[20px] border border-line bg-surface p-6 text-muted">
            {t("error")}
          </div>
        )}
        {status === "ready" && listings.length === 0 && (
          <div className="rounded-[20px] border border-line bg-surface p-6 text-muted">
            {t("empty")}
          </div>
        )}
        {status === "ready" && listings.length > 0 && (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  const hero = useTranslations("hero");
  const services = useTranslations("services");
  const steps = useTranslations("steps");
  const trust = useTranslations("trust");
  const join = useTranslations("join");
  const metadata = useTranslations("metadata");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name: metadata("organization"), url: siteUrl },
      {
        "@type": "WebSite",
        name: metadata("organization"),
        description: metadata("description"),
        url: siteUrl,
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteUrl}/search?sector={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <SiteHeader />
      <main className="flex flex-col">
        <section className="bg-[linear-gradient(135deg,#E3EDFF,#FFF1E6)] px-[clamp(16px,4vw,48px)] py-[clamp(40px,7vw,80px)] pb-[clamp(48px,7vw,88px)]">
          <div className="mx-auto flex max-w-[1100px] flex-col gap-5">
            <div className="text-sm font-semibold text-brand">{hero("eyebrow")}</div>
            <h1 className="m-0 max-w-[760px] text-[clamp(34px,5.2vw,58px)] font-bold leading-[1.08] tracking-[-0.03em] text-ink">
              {hero("title")}
            </h1>
            <p className="m-0 max-w-[620px] text-[18px] leading-[1.55] text-body">
              {hero("subtitle")}
            </p>
            <SearchCard />
          </div>
        </section>

        <section className="px-[clamp(16px,4vw,48px)] pb-6 pt-[clamp(40px,6vw,72px)]">
          <div className="mx-auto flex max-w-[1100px] flex-col gap-7">
            <div className="flex flex-col gap-2">
              <h2 className="m-0 text-[clamp(26px,3.4vw,36px)] font-bold tracking-tight text-ink">
                {services("title")}
              </h2>
              <p className="m-0 text-[17px] text-muted">{services("subtitle")}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ServiceCard
                titleKey="shiftingTitle"
                descriptionKey="shiftingDescription"
                linkKey="shiftingLink"
                slug="shifting"
                icon="truck"
              />
              <ServiceCard
                titleKey="renovationTitle"
                descriptionKey="renovationDescription"
                linkKey="renovationLink"
                slug="renovation"
                warm
                icon="tool"
              />
              <ServiceCard
                titleKey="interiorTitle"
                descriptionKey="interiorDescription"
                linkKey="interiorLink"
                slug="interior-design"
                icon="chair"
              />
              <ServiceCard
                titleKey="repairTitle"
                descriptionKey="repairDescription"
                linkKey="repairLink"
                slug="electrician-plumber"
                warm
                icon="bolt"
              />
            </div>
          </div>
        </section>

        <FeaturedListings />

        <section className="bg-surface px-[clamp(16px,4vw,48px)] py-[clamp(40px,6vw,72px)]">
          <div className="mx-auto flex max-w-[1100px] flex-col gap-8">
            <div className="flex flex-col gap-2">
              <div className="text-sm font-semibold text-brand">{steps("eyebrow")}</div>
              <h2 className="m-0 text-[clamp(26px,3.4vw,36px)] font-bold tracking-tight text-ink">
                {steps("title")}
              </h2>
            </div>
            <StepList />
          </div>
        </section>

        <section className="px-[clamp(16px,4vw,48px)] py-[clamp(40px,6vw,72px)]">
          <div className="mx-auto flex max-w-[1100px] flex-col gap-7">
            <h2 className="m-0 max-w-[640px] text-[clamp(26px,3.4vw,36px)] font-bold tracking-tight text-ink">
              {trust("title")}
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              <TrustCard
                title={trust("agentsTitle")}
                description={trust("agentsDescription")}
                tone="green"
              />
              <TrustCard
                title={trust("reviewsTitle")}
                description={trust("reviewsDescription")}
                tone="blue"
              />
              <TrustCard
                title={trust("fakeTitle")}
                description={trust("fakeDescription")}
                tone="warm"
              />
            </div>
          </div>
        </section>

        <section className="px-[clamp(16px,4vw,48px)] pb-[clamp(40px,6vw,72px)]">
          <div className="mx-auto grid max-w-[1100px] gap-5 md:grid-cols-2">
            <JoinCard
              title={join("agentTitle")}
              description={join("agentDescription")}
              linkLabel={join("agentLink")}
              href="/properties/new"
              tone="dark"
            />
            <JoinCard
              title={join("providerTitle")}
              description={join("providerDescription")}
              linkLabel={join("providerLink")}
              href="/providers/join"
              tone="brand"
            />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
