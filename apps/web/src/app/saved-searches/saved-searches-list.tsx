"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type SavedSearchItem = {
  id: string;
  name: string;
  filters: Record<string, unknown>;
  emailEnabled: boolean;
  createdAt: string;
};

function buildSearchHref(filters: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) {
      if (value.length > 0) params.set(key, value.map(String).join(","));
    } else if (value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `/search?${qs}` : "/search";
}

export function SavedSearchesList() {
  const t = useTranslations("savedSearchesPage");
  const nav = useTranslations("nav");
  const { user } = useAuth();
  const [items, setItems] = useState<SavedSearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchSearches() {
      try {
        const response = await authenticatedFetch(getApiUrl("/saved-searches"));
        if (!response.ok) throw new Error("Saved searches failed");
        const data = (await response.json()) as { items: SavedSearchItem[] };
        if (!cancelled) {
          setItems(data.items);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchSearches();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, user]);

  function retryLoad() {
    setLoading(true);
    setFailed(false);
    setReloadKey((k) => k + 1);
  }

  async function toggleDigest(item: SavedSearchItem) {
    setActionError(null);
    try {
      const response = await authenticatedFetch(getApiUrl(`/saved-searches/${item.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailEnabled: !item.emailEnabled }),
      });
      if (!response.ok) throw new Error("Update failed");
      const updated = (await response.json()) as SavedSearchItem;
      setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
    } catch {
      setActionError(t("updateFailed"));
    }
  }

  async function removeSearch(id: string) {
    setActionError(null);
    try {
      const response = await authenticatedFetch(getApiUrl(`/saved-searches/${id}`), {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Delete failed");
      setItems((current) => current.filter((entry) => entry.id !== id));
    } catch {
      setActionError(t("deleteFailed"));
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-body">{t("description")}</p>
      </header>

      {actionError && (
        <p className="text-sm text-red-700" role="alert">
          {actionError}
        </p>
      )}

      {!user ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <Link
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
            href="/sign-in?returnTo=%2Fsaved-searches"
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
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5"
              key={item.id}
            >
              <div>
                <h2 className="text-lg font-semibold text-ink">{item.name}</h2>
                <p className="mt-1 text-sm text-muted">
                  {item.emailEnabled ? t("emailEnabled") : t("emailDisabled")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white"
                  href={buildSearchHref(item.filters)}
                >
                  {t("search")}
                </Link>
                <button
                  className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink"
                  onClick={() => void toggleDigest(item)}
                  type="button"
                >
                  {item.emailEnabled ? t("disableDigest") : t("enableDigest")}
                </button>
                <button
                  className="min-h-11 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700"
                  onClick={() => void removeSearch(item.id)}
                  type="button"
                >
                  {t("delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
