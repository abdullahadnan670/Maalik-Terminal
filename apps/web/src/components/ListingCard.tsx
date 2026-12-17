"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useOptionalAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

export type Listing = {
  id: string;
  title: string;
  pricePkr: number;
  purpose: "sale" | "rent";
  sector?: string;
  society?: string;
  city?: string;
  areaValue?: number;
  areaUnit?: string;
  bedrooms?: number;
  bathrooms?: number;
  coverUrl?: string;
  verified?: boolean;
};

export function ListingCard({
  listing,
  initialSaved = false,
  onSavedChange,
}: {
  listing: Listing;
  initialSaved?: boolean;
  onSavedChange?: (propertyId: string, saved: boolean) => void;
}) {
  const t = useTranslations("listings");
  const auth = useOptionalAuth();
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);
  const saved = savedOverride ?? initialSaved;
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [favoriteMessage, setFavoriteMessage] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactFailed, setContactFailed] = useState(false);

  async function toggleFavorite() {
    if (!auth) {
      const next = !saved;
      setSavedOverride(next);
      onSavedChange?.(listing.id, next);
      return;
    }

    if (!auth.user) {
      setFavoriteMessage(t("favoriteSignInRequired"));
      return;
    }

    if (savingFavorite) return;
    const next = !saved;
    setSavingFavorite(true);
    setFavoriteMessage(null);
    setSavedOverride(next);
    try {
      const response = await authenticatedFetch(getApiUrl(`/favorites/${listing.id}`), {
        method: next ? "POST" : "DELETE",
      });
      if (!response.ok) throw new Error("Favorite update failed");
      onSavedChange?.(listing.id, next);
    } catch {
      setSavedOverride(!next);
      setFavoriteMessage(t("favoriteFailed"));
    } finally {
      setSavingFavorite(false);
    }
  }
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

  async function revealContact() {
    if (phone) {
      setPhone(null);
      return;
    }

    setContactLoading(true);
    setContactFailed(false);
    try {
      const response = await fetch(getApiUrl(`/properties/public/${listing.id}/contact`), {
        method: "POST",
      });
      if (!response.ok) throw new Error("Contact request failed");
      const result = (await response.json()) as { phone: string };
      setPhone(result.phone);
    } catch {
      setContactFailed(true);
    } finally {
      setContactLoading(false);
    }
  }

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
          disabled={savingFavorite}
          onClick={() => void toggleFavorite()}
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
          {listing.purpose === "rent" ? ` ${t("perMonth")}` : ""}
        </div>
        <a
          href={`/properties/${listing.id}`}
          className="text-[15px] font-medium text-ink hover:text-brand"
        >
          {listing.title}
        </a>
        {location && (
          <div className="text-sm text-muted">
            {location}
            {listing.city ? `, ${listing.city}` : ""}
          </div>
        )}
        {area && <div className="text-sm text-muted">{area}</div>}
        {phone && (
          <a href={`tel:${phone}`} className="mt-1 text-sm font-semibold text-brand">
            {phone}
          </a>
        )}
        {favoriteMessage && (
          <p className="text-sm text-red-700" role="alert">
            {favoriteMessage}
          </p>
        )}
        {contactFailed && (
          <p className="text-sm text-red-700" role="alert">
            {t("contactFailed")}
          </p>
        )}
        <div className="mt-2 flex gap-2">
          <Link
            href={`/inbox?propertyId=${listing.id}`}
            className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-brand text-[15px] font-semibold text-white hover:bg-brand-dark"
          >
            {t("message")}
          </Link>
          <button
            type="button"
            disabled={contactLoading}
            onClick={() => void revealContact()}
            className="min-h-11 flex-1 rounded-xl border border-[#D0D5DD] text-[15px] font-semibold text-ink"
          >
            {contactLoading ? t("loadingContact") : phone ? t("hideContact") : t("call")}
          </button>
        </div>
      </div>
    </article>
  );
}
