"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";

export type Listing = {
  id: string;
  title: string;
  pricePkr: number;
  purpose: "sale" | "rent";
  sector?: string;
  society?: string;
  areaValue?: number;
  areaUnit?: string;
  bedrooms?: number;
  bathrooms?: number;
  coverUrl?: string;
  verified?: boolean;
  phone?: string;
};

export function ListingCard({ listing }: { listing: Listing }) {
  const t = useTranslations("listings");
  const [saved, setSaved] = useState(false);
  const [contactVisible, setContactVisible] = useState(false);
  const location = listing.sector || listing.society || "";
  const price = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(
    listing.pricePkr,
  );
  const area = [
    listing.areaValue ? `${listing.areaValue} ${listing.areaUnit || ""}`.trim() : null,
    listing.bedrooms ? `${listing.bedrooms} ${t("beds")}` : null,
    listing.bathrooms ? `${listing.bathrooms} ${t("baths")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="flex flex-col overflow-hidden rounded-[20px] border border-line bg-white">
      <div className="relative flex h-[190px] items-center justify-center bg-line text-sm text-muted">
        {listing.coverUrl ? (
          <Image
            src={listing.coverUrl}
            alt={listing.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover"
            unoptimized
          />
        ) : (
          <span>{t("coverPlaceholder")}</span>
        )}
        {listing.verified && (
          <span className="absolute start-3 top-3 rounded-full bg-verified-soft px-2.5 py-1.5 text-[13px] font-semibold text-verified">
            {t("verified")}
          </span>
        )}
        <button
          type="button"
          className={`absolute end-2 top-2 flex size-11 items-center justify-center rounded-full border border-line bg-white text-ink ${saved ? "text-brand" : ""}`}
          aria-label={saved ? t("unsave") : t("save")}
          aria-pressed={saved}
          onClick={() => setSaved((value) => !value)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.8-8 11-8 11z" />
          </svg>
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-[18px]">
        <div className="text-xl font-bold text-ink">
          PKR {price}
          {listing.purpose === "rent" ? " / month" : ""}
        </div>
        <a
          href={`/listings/${listing.id}`}
          className="text-[15px] font-medium text-ink hover:text-brand"
        >
          {listing.title}
        </a>
        {location && <div className="text-sm text-muted">{location}, Islamabad</div>}
        {area && <div className="text-sm text-muted">{area}</div>}
        {contactVisible && listing.phone && (
          <a href={`tel:${listing.phone}`} className="mt-1 text-sm font-semibold text-brand">
            {listing.phone}
          </a>
        )}
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl bg-brand text-[15px] font-semibold text-white hover:bg-brand-dark"
          >
            {t("message")}
          </button>
          <button
            type="button"
            onClick={() => setContactVisible((value) => !value)}
            className="min-h-11 flex-1 rounded-xl border border-[#D0D5DD] text-[15px] font-semibold text-ink"
          >
            {contactVisible ? t("hideContact") : t("call")}
          </button>
        </div>
      </div>
    </article>
  );
}
