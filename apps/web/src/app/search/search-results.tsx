"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useOptionalAuth } from "@/components/AuthProvider";
import { ListingCard } from "@/components/ListingCard";
import { MapView } from "@/components/MapView";
import type { MapLocation, MapBounds } from "@/components/MapView";
import type { Listing } from "@/components/ListingCard";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type SearchProperty = Listing & {
  area: { name: string; city: string } | null;
  verifiedAt: string | null;
  latitude: number | null;
  longitude: number | null;
};

type SearchResponse = {
  items: SearchProperty[];
  nextCursor: string | null;
};

type FilterValues = {
  minPrice: string;
  maxPrice: string;
  minBedrooms: string;
  minBathrooms: string;
  furnished: string;
  amenities: string;
  sort: string;
};

const apiFilterKeys = [
  "purpose",
  "type",
  "minPrice",
  "maxPrice",
  "minBedrooms",
  "minBathrooms",
  "furnished",
  "amenities",
  "sort",
  "limit",
  "cursor",
  "minLatitude",
  "maxLatitude",
  "minLongitude",
  "maxLongitude",
] as const;

function getFilters(queryString: string): FilterValues {
  const params = new URLSearchParams(queryString);
  return {
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
    minBedrooms: params.get("minBedrooms") ?? "",
    minBathrooms: params.get("minBathrooms") ?? "",
    furnished: params.get("furnished") ?? "",
    amenities: params.get("amenities") ?? "",
    sort: params.get("sort") ?? "newest",
  };
}

function toListingCard(property: SearchProperty): Listing {
  return {
    id: property.id,
    title: property.title,
    pricePkr: property.pricePkr,
    purpose: property.purpose,
    sector: property.area?.name ?? undefined,
    city: property.area?.city ?? undefined,
    areaValue:
      property.areaValue === null || property.areaValue === undefined
        ? undefined
        : Number(property.areaValue),
    areaUnit: property.areaUnit ?? undefined,
    bedrooms: property.bedrooms ?? undefined,
    bathrooms: property.bathrooms ?? undefined,
    coverUrl: property.coverUrl ?? undefined,
    verified: Boolean(property.verifiedAt),
  };
}

export function SearchResults() {
  const t = useTranslations("searchResults");
  const auth = useOptionalAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryString = searchParams.toString();
  const serviceCategory = searchParams.get("category");
  const [items, setItems] = useState<SearchProperty[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set());
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveEmailEnabled, setSaveEmailEnabled] = useState(true);
  const [savingSearch, setSavingSearch] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const [filters, setFilters] = useState<FilterValues>(() => getFilters(queryString));
  const [reloadKey, setReloadKey] = useState(0);

  const apiQuery = useMemo(() => {
    const source = new URLSearchParams(queryString);
    const target = new URLSearchParams();
    for (const key of apiFilterKeys) {
      for (const value of source.getAll(key)) target.append(key, value);
    }
    const area = source.get("area") ?? source.get("sector");
    if (area) target.set("area", area);
    return target.toString();
  }, [queryString]);

  useEffect(() => {
    if (serviceCategory) return;

    const controller = new AbortController();

    async function loadResults() {
      try {
        const suffix = apiQuery ? `?${apiQuery}` : "";
        const response = await fetch(getApiUrl(`/properties/public/search${suffix}`), {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Property search failed");
        const result = (await response.json()) as SearchResponse;
        setItems(result.items);
        setNextCursor(result.nextCursor);
      } catch {
        if (!controller.signal.aborted) {
          setItems([]);
          setNextCursor(null);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadResults();
    return () => controller.abort();
  }, [apiQuery, reloadKey, serviceCategory]);

  useEffect(() => {
    if (!auth?.user || items.length === 0) return;

    const controller = new AbortController();
    const params = new URLSearchParams();
    for (const item of items) params.append("propertyIds", item.id);

    async function loadFavorites() {
      try {
        const response = await authenticatedFetch(
          getApiUrl(`/favorites/status?${params.toString()}`),
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const result = (await response.json()) as { favoriteIds: string[] };
        setFavoriteIds(new Set(result.favoriteIds));
      } catch {
        // Non-blocking: listings remain usable if favorite status check fails.
      }
    }

    void loadFavorites();
    return () => controller.abort();
  }, [auth?.user, items]);

  async function saveCurrentSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = saveName.trim();
    if (!trimmedName || savingSearch) return;

    const params = new URLSearchParams(apiQuery);
    const savedFilters: Record<string, unknown> = {};
    for (const key of ["purpose", "type", "area", "sort"] as const) {
      const value = params.get(key);
      if (value) savedFilters[key] = value;
    }
    for (const key of [
      "minPrice",
      "maxPrice",
      "minBedrooms",
      "minBathrooms",
      "minLatitude",
      "maxLatitude",
      "minLongitude",
      "maxLongitude",
    ] as const) {
      const value = params.get(key);
      if (value !== null && value !== "" && Number.isFinite(Number(value))) {
        savedFilters[key] = Number(value);
      }
    }
    const furnished = params.get("furnished");
    if (furnished === "true" || furnished === "false") {
      savedFilters.furnished = furnished === "true";
    }
    const amenities = params
      .getAll("amenities")
      .flatMap((entry) => entry.split(","))
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (amenities.length > 0) savedFilters.amenities = amenities;

    if (Object.keys(savedFilters).length === 0) {
      savedFilters.sort = "newest";
    }

    setSavingSearch(true);
    setSaveStatus("idle");
    try {
      const response = await authenticatedFetch(getApiUrl("/saved-searches"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          filters: savedFilters,
          emailEnabled: saveEmailEnabled,
        }),
      });
      if (!response.ok) throw new Error("Save search failed");
      setSaveStatus("saved");
      setSaveName("");
      setSaveOpen(false);
    } catch {
      setSaveStatus("error");
    } finally {
      setSavingSearch(false);
    }
  }

  const mapLocations = useMemo(
    () =>
      items.flatMap((property): MapLocation[] =>
        property.latitude === null || property.longitude === null
          ? []
          : [
              {
                latitude: property.latitude,
                longitude: property.longitude,
              },
            ],
      ),
    [items],
  );

  const applyBounds = useCallback(
    (bounds: MapBounds) => {
      const params = new URLSearchParams(queryString);
      for (const [key, value] of Object.entries(bounds)) {
        const rounded = value.toFixed(5);
        if (params.get(key) === rounded) continue;
        params.set(key, rounded);
      }
      if (params.toString() !== queryString) {
        params.delete("cursor");
        router.replace(`/search?${params.toString()}`, { scroll: false });
      }
    },
    [queryString, router],
  );

  function updateFilter(key: keyof FilterValues, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams(queryString);
    for (const key of [
      "minPrice",
      "maxPrice",
      "minBedrooms",
      "minBathrooms",
      "furnished",
      "amenities",
      "sort",
    ] as const) {
      const value = filters[key].trim();
      if (value && !(key === "sort" && value === "newest")) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }
    params.delete("cursor");
    router.push(`/search?${params.toString()}`, { scroll: false });
    setFiltersOpen(false);
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const params = new URLSearchParams(apiQuery);
      params.set("cursor", nextCursor);
      const response = await fetch(getApiUrl(`/properties/public/search?${params.toString()}`));
      if (!response.ok) throw new Error("More properties could not be loaded");
      const result = (await response.json()) as SearchResponse;
      setItems((current) => [...current, ...result.items]);
      setNextCursor(result.nextCursor);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section aria-labelledby="search-results-title" className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="search-results-title" className="text-2xl font-bold text-ink">
            {t("title")}
          </h2>
          {!loading && !failed && !serviceCategory && (
            <p className="mt-1 text-sm text-muted">{t("resultCount", { count: items.length })}</p>
          )}
        </div>
        {!serviceCategory && (
          <div className="flex flex-wrap items-center gap-2">
            {auth?.user ? (
              <button
                aria-expanded={saveOpen}
                className="min-h-11 rounded-xl border border-line px-4 font-semibold text-ink"
                onClick={() => {
                  setSaveOpen((open) => !open);
                  setSaveStatus("idle");
                }}
                type="button"
              >
                {t("saveSearch")}
              </button>
            ) : (
              <Link
                className="flex min-h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold text-ink"
                href={`/sign-in?returnTo=${encodeURIComponent(queryString ? `/search?${queryString}` : "/search")}`}
              >
                {t("signInToSave")}
              </Link>
            )}
            <button
              aria-controls="search-filters"
              aria-expanded={filtersOpen}
              className="min-h-11 rounded-xl border border-line px-4 font-semibold text-ink"
              onClick={() => setFiltersOpen((open) => !open)}
              type="button"
            >
              {filtersOpen ? t("hideFilters") : t("showFilters")}
            </button>
          </div>
        )}
      </header>

      {saveOpen && (
        <form
          className="flex flex-wrap items-end gap-4 rounded-2xl border border-line bg-surface p-4"
          onSubmit={(event) => void saveCurrentSearch(event)}
        >
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm font-medium text-ink">
            {t("saveSearchName")}
            <input
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              maxLength={100}
              onChange={(event) => setSaveName(event.target.value)}
              required
              value={saveName}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
            <input
              checked={saveEmailEnabled}
              onChange={(event) => setSaveEmailEnabled(event.target.checked)}
              type="checkbox"
            />
            {t("emailDigest")}
          </label>
          <button
            className="min-h-11 rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            disabled={savingSearch}
            type="submit"
          >
            {savingSearch ? t("savingSearch") : t("saveSearch")}
          </button>
        </form>
      )}
      {saveStatus === "saved" && (
        <p className="text-sm text-verified" role="status">
          {t("searchSaved")}{" "}
          <Link className="underline" href="/saved-searches">
            {t("viewSavedSearches")}
          </Link>
        </p>
      )}
      {saveStatus === "error" && (
        <p className="text-sm text-red-700" role="alert">
          {t("searchSaveFailed")}
        </p>
      )}

      {filtersOpen && (
        <form
          id="search-filters"
          className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={applyFilters}
        >
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("minPrice")}
            <input
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              min="0"
              onChange={(event) => updateFilter("minPrice", event.target.value)}
              type="number"
              value={filters.minPrice}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("maxPrice")}
            <input
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              min="1"
              onChange={(event) => updateFilter("maxPrice", event.target.value)}
              type="number"
              value={filters.maxPrice}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("minBedrooms")}
            <input
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              min="0"
              max="99"
              onChange={(event) => updateFilter("minBedrooms", event.target.value)}
              type="number"
              value={filters.minBedrooms}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("minBathrooms")}
            <input
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              min="0"
              max="99"
              onChange={(event) => updateFilter("minBathrooms", event.target.value)}
              type="number"
              value={filters.minBathrooms}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("furnished")}
            <select
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              onChange={(event) => updateFilter("furnished", event.target.value)}
              value={filters.furnished}
            >
              <option value="">{t("any")}</option>
              <option value="true">{t("yes")}</option>
              <option value="false">{t("no")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("amenities")}
            <input
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              onChange={(event) => updateFilter("amenities", event.target.value)}
              placeholder={t("amenitiesPlaceholder")}
              value={filters.amenities}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            {t("sort")}
            <select
              className="min-h-11 rounded-lg border border-line bg-white px-3"
              onChange={(event) => updateFilter("sort", event.target.value)}
              value={filters.sort}
            >
              <option value="newest">{t("newest")}</option>
              <option value="price_asc">{t("lowestPrice")}</option>
              <option value="price_desc">{t("highestPrice")}</option>
            </select>
          </label>
          <button
            className="min-h-11 self-end rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark"
            type="submit"
          >
            {t("applyFilters")}
          </button>
        </form>
      )}

      {serviceCategory ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-body">
          {t("servicesUnavailable")}
        </div>
      ) : failed ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <p className="text-body">{t("loadFailed")}</p>
          <button
            className="mt-3 min-h-11 rounded-xl bg-brand px-4 font-semibold text-white"
            onClick={() => {
              setLoading(true);
              setFailed(false);
              setReloadKey((current) => current + 1);
            }}
            type="button"
          >
            {t("retry")}
          </button>
        </div>
      ) : loading ? (
        <div
          aria-label={t("loading")}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div
              aria-hidden="true"
              className="h-[320px] animate-pulse rounded-2xl bg-surface"
              key={index}
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <h3 className="text-lg font-semibold text-ink">{t("emptyTitle")}</h3>
          <p className="mt-2 text-sm text-body">{t("emptyDescription")}</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="grid content-start gap-4 sm:grid-cols-2 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto lg:pe-2">
            {items.map((property) => (
              <ListingCard
                initialSaved={Boolean(auth?.user) && favoriteIds.has(property.id)}
                key={property.id}
                listing={toListingCard(property)}
                onSavedChange={(propertyId, saved) => {
                  setFavoriteIds((current) => {
                    const next = new Set(current);
                    if (saved) next.add(propertyId);
                    else next.delete(propertyId);
                    return next;
                  });
                }}
              />
            ))}
            {moreFailed && (
              <p className="text-sm text-red-700" role="alert">
                {t("loadMoreFailed")}
              </p>
            )}
            {nextCursor && (
              <button
                className="min-h-11 rounded-xl border border-line px-4 font-semibold text-ink disabled:opacity-60 sm:col-span-2"
                disabled={loadingMore}
                onClick={() => void loadMore()}
                type="button"
              >
                {loadingMore ? t("loadingMore") : t("loadMore")}
              </button>
            )}
          </div>
          <div className="lg:sticky lg:top-4 lg:self-start">
            <MapView
              className="h-[420px] lg:h-[calc(100vh-160px)]"
              locations={mapLocations}
              onBoundsChange={applyBounds}
            />
          </div>
        </div>
      )}
    </section>
  );
}
