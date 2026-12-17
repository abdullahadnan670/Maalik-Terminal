"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { ListingCard, type Listing } from "@/components/ListingCard";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type FavoritesResponse = {
  items: Listing[];
  nextCursor: string | null;
};

export function FavoritesList() {
  const t = useTranslations("favoritesPage");
  const nav = useTranslations("nav");
  const { user } = useAuth();
  const [items, setItems] = useState<Listing[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchFavorites() {
      try {
        const response = await authenticatedFetch(getApiUrl("/favorites"));
        if (!response.ok) throw new Error("Favorites failed");
        const data = (await response.json()) as FavoritesResponse;
        if (!cancelled) {
          setItems(data.items);
          setNextCursor(data.nextCursor);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchFavorites();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, user]);

  function retryLoad() {
    setLoading(true);
    setFailed(false);
    setReloadKey((k) => k + 1);
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const response = await authenticatedFetch(
        getApiUrl(`/favorites?cursor=${encodeURIComponent(nextCursor)}`),
      );
      if (!response.ok) throw new Error("Load more favorites failed");
      const data = (await response.json()) as FavoritesResponse;
      setItems((current) => [...current, ...data.items]);
      setNextCursor(data.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-body">{t("description")}</p>
      </header>

      {!user ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <Link
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
            href="/sign-in?returnTo=%2Ffavorites"
          >
            {nav("signIn")}
          </Link>
        </div>
      ) : loading ? (
        <p className="text-muted" role="status">
          {t("loading")}
        </p>
      ) : failed ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-red-700" role="alert">
            {t("loadFailed")}
          </p>
          <button
            className="mt-3 min-h-11 rounded-xl bg-brand px-4 font-semibold text-white"
            onClick={() => retryLoad()}
            type="button"
          >
            {t("retry")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-muted">{t("empty")}</p>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((listing) => (
              <ListingCard
                initialSaved
                key={listing.id}
                listing={listing}
                onSavedChange={(propertyId, saved) => {
                  if (!saved) {
                    setItems((current) => current.filter((item) => item.id !== propertyId));
                  }
                }}
              />
            ))}
          </div>
          {nextCursor && (
            <button
              className="min-h-11 self-start rounded-xl border border-line px-4 font-semibold text-ink disabled:opacity-60"
              disabled={loadingMore}
              onClick={() => void loadMore()}
              type="button"
            >
              {loadingMore ? t("loadingMore") : t("loadMore")}
            </button>
          )}
        </>
      )}
    </section>
  );
}
