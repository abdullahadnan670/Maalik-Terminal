import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MapView } from "@/components/MapView";
import type { MapLocation } from "@/components/MapView";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getApiUrl } from "@/lib/api-url";
import { ContactReveal } from "./contact-reveal";
import { ReportButton } from "./report-button";

type PropertyDetail = {
  id: string;
  purpose: "sale" | "rent";
  type: "house" | "flat" | "plot" | "commercial";
  title: string;
  description: string;
  pricePkr: number;
  areaValue: number | string;
  areaUnit: "marla" | "kanal" | "sqft";
  bedrooms: number | null;
  bathrooms: number | null;
  furnished: boolean | null;
  amenities: string[];
  verifiedAt: string | null;
  area: { name: string; city: string } | null;
  owner: {
    name: string | null;
    avatarUrl: string | null;
    agentProfile: {
      agencyName: string | null;
      verificationStatus: string;
    } | null;
  };
  media: Array<{
    id: string;
    url: string | null;
    width: number | null;
    height: number | null;
    order: number;
  }>;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
  updatedAt: string;
};

type PageProps = { params: Promise<{ id: string }> };

async function getProperty(id: string): Promise<PropertyDetail | null> {
  const response = await fetch(getApiUrl(`/properties/public/${id}`), {
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Published property could not be loaded");
  return (await response.json()) as PropertyDetail;
}

function getLocation(property: PropertyDetail): MapLocation | null {
  if (property.latitude === null || property.longitude === null) return null;
  return { latitude: property.latitude, longitude: property.longitude };
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(price);
}

function getStructuredData(property: PropertyDetail, url: string) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const schemaPropertyType =
    property.type === "flat"
      ? "Apartment"
      : property.type === "plot"
        ? "LandParcel"
        : property.type === "commercial"
          ? "Place"
          : "House";

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: property.title,
    description: property.description,
    url,
    image: property.media.flatMap((media) => (media.url ? [media.url] : [])),
    category: property.type,
    brand: { "@type": "Organization", name: property.owner.name ?? siteUrl },
    offers: {
      "@type": "Offer",
      price: property.pricePkr,
      priceCurrency: "PKR",
      availability: "https://schema.org/InStock",
      businessFunction:
        property.purpose === "rent"
          ? "http://purl.org/goodrelations/v1#LeaseOut"
          : "http://purl.org/goodrelations/v1#Sell",
      itemOffered: {
        "@type": schemaPropertyType,
        name: property.title,
        address: property.area
          ? {
              "@type": "PostalAddress",
              addressLocality: property.area.name,
              addressRegion: property.area.city,
              addressCountry: "PK",
            }
          : undefined,
      },
    },
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const property = await getProperty(id);
  if (!property) return { title: "Property not found" };

  const t = await getTranslations("propertyDetails");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const url = `${siteUrl}/properties/${property.id}`;
  const description = property.description.slice(0, 300);
  const coverImage = property.media.find((media) => media.url)?.url;

  return {
    title: t("metadataTitle", { title: property.title }),
    description,
    alternates: { canonical: url },
    openGraph: {
      title: property.title,
      description,
      url,
      type: "article",
      ...(coverImage ? { images: [{ url: coverImage, alt: property.title }] } : {}),
    },
    twitter: {
      card: coverImage ? "summary_large_image" : "summary",
      title: property.title,
      description,
      ...(coverImage ? { images: [coverImage] } : {}),
    },
  };
}

export default async function PropertyDetailsPage({ params }: PageProps) {
  const { id } = await params;
  const property = await getProperty(id);
  if (!property) notFound();

  const t = await getTranslations("propertyDetails");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const url = `${siteUrl}/properties/${property.id}`;
  const structuredData = JSON.stringify(getStructuredData(property, url)).replace(/</g, "\\u003c");
  const location = getLocation(property);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <SiteHeader />
      <main className="mx-auto flex min-h-[60vh] w-full max-w-[1100px] flex-col gap-8 px-[clamp(16px,4vw,48px)] py-8 sm:py-12">
        <nav aria-label={t("breadcrumb")} className="text-sm text-muted">
          <Link className="hover:text-brand" href="/search">
            {t("search")}
          </Link>
          <span aria-hidden="true"> / </span>
          <span>{property.area?.name ?? property.area?.city ?? t("property")}</span>
        </nav>

        <section className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          {property.media.length > 0 ? (
            property.media.slice(0, 5).map((media, index) => (
              <div
                className={`relative min-h-56 overflow-hidden rounded-2xl bg-surface ${
                  index === 0 ? "sm:row-span-2 sm:min-h-[440px]" : "sm:min-h-[218px]"
                }`}
                key={media.id}
              >
                {media.url && (
                  <Image
                    alt={property.title}
                    className="object-cover"
                    fill
                    priority={index === 0}
                    sizes={
                      index === 0
                        ? "(max-width: 640px) 100vw, 66vw"
                        : "(max-width: 640px) 100vw, 33vw"
                    }
                    src={media.url}
                    unoptimized
                  />
                )}
              </div>
            ))
          ) : (
            <div className="flex min-h-[320px] items-center justify-center rounded-2xl bg-surface text-sm text-muted sm:col-span-2">
              {t("noPhotos")}
            </div>
          )}
        </section>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <article className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-brand">
                  {t(property.purpose)}
                </p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                  {property.title}
                </h1>
                <p className="mt-2 text-muted">
                  {property.area?.name}
                  {property.area ? ", " : ""}
                  {property.area?.city}
                </p>
              </div>
              {property.verifiedAt && (
                <span className="rounded-full bg-verified-soft px-3 py-1.5 text-sm font-semibold text-verified">
                  {t("verified")}
                </span>
              )}
            </div>

            <p className="mt-6 text-3xl font-bold text-ink">
              {t("price", { price: formatPrice(property.pricePkr) })}
              {property.purpose === "rent" ? (
                <span className="text-base font-medium text-muted"> {t("perMonth")}</span>
              ) : null}
            </p>

            <dl className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [t("typeLabel"), t(property.type)],
                [t("sizeLabel"), `${property.areaValue} ${t(property.areaUnit)}`],
                [t("bedrooms"), property.bedrooms ?? t("notSpecified")],
                [t("bathrooms"), property.bathrooms ?? t("notSpecified")],
                [
                  t("furnished"),
                  property.furnished === null
                    ? t("notSpecified")
                    : property.furnished
                      ? t("yes")
                      : t("no"),
                ],
              ].map(([label, value]) => (
                <div className="rounded-xl border border-line p-4" key={label}>
                  <dt className="text-xs font-medium text-muted">{label}</dt>
                  <dd className="mt-1 font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>

            <section className="mt-9">
              <h2 className="text-xl font-semibold text-ink">{t("description")}</h2>
              <p className="mt-3 whitespace-pre-line leading-7 text-body">{property.description}</p>
            </section>

            {property.amenities.length > 0 && (
              <section className="mt-9">
                <h2 className="text-xl font-semibold text-ink">{t("amenities")}</h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {property.amenities.map((amenity) => (
                    <li
                      className="rounded-full bg-surface px-3 py-2 text-sm text-ink"
                      key={amenity}
                    >
                      {amenity}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="mt-9">
              <h2 className="mb-3 text-xl font-semibold text-ink">{t("location")}</h2>
              {property.area && (
                <p className="mb-3 text-muted">
                  {property.area.name}, {property.area.city}
                </p>
              )}
              <MapView
                className="h-[320px]"
                latitude={location?.latitude}
                longitude={location?.longitude}
                selectedLocation={location}
              />
            </section>
          </article>

          <aside className="h-fit rounded-2xl border border-line bg-white p-5 shadow-sm lg:sticky lg:top-6">
            <h2 className="text-lg font-semibold text-ink">{t("agent")}</h2>
            <div className="mt-4 flex items-center gap-3">
              {property.owner.avatarUrl ? (
                <Image
                  alt=""
                  className="size-12 rounded-full object-cover"
                  height={48}
                  src={property.owner.avatarUrl}
                  unoptimized
                  width={48}
                />
              ) : (
                <div aria-hidden="true" className="size-12 rounded-full bg-surface" />
              )}
              <div>
                <p className="font-semibold text-ink">
                  {property.owner.agentProfile?.agencyName ?? property.owner.name ?? t("agent")}
                </p>
                {property.owner.agentProfile?.verificationStatus === "verified" && (
                  <p className="text-xs font-medium text-verified">{t("verifiedAgent")}</p>
                )}
              </div>
            </div>
            <div className="mt-5 grid gap-2">
              <Link
                className="flex min-h-12 items-center justify-center rounded-xl bg-brand px-4 text-center font-semibold text-white hover:bg-brand-dark"
                href={`/inbox?propertyId=${property.id}`}
              >
                {t("message")}
              </Link>
              <ContactReveal propertyId={property.id} />
            </div>
            <p className="mt-3 text-xs leading-5 text-muted">{t("contactHint")}</p>
            <div className="mt-5 rounded-xl border border-line bg-surface p-4">
              <h3 className="text-sm font-semibold text-ink">{t("needServicesTitle")}</h3>
              <p className="mt-1 text-xs text-muted">{t("needServicesDescription")}</p>
              <div className="mt-3 flex flex-col gap-2">
                <Link
                  className="flex min-h-10 items-center justify-center rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
                  href={`/services/request?category=electrician&propertyId=${property.id}${property.area ? `&area=${encodeURIComponent(property.area.name)}&address=${encodeURIComponent(`${property.area.name}, ${property.area.city}`)}` : ""}`}
                >
                  {t("bookElectrician")}
                </Link>
                <Link
                  className="flex min-h-10 items-center justify-center rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
                  href={`/services/request?category=plumber&propertyId=${property.id}${property.area ? `&area=${encodeURIComponent(property.area.name)}&address=${encodeURIComponent(`${property.area.name}, ${property.area.city}`)}` : ""}`}
                >
                  {t("bookPlumber")}
                </Link>
              </div>
            </div>
            <ReportButton propertyId={property.id} />
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
