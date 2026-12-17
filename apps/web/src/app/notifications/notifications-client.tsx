"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

type Preferences = {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  priceDropAlerts: boolean;
};

export function NotificationsClient() {
  const t = useTranslations("notificationsPage");
  const nav = useTranslations("nav");
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [prefs, setPrefs] = useState<Preferences>({
    inAppEnabled: true,
    emailEnabled: true,
    pushEnabled: false,
    priceDropAlerts: true,
  });
  const [loading, setLoading] = useState(true);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      try {
        const [notifRes, prefRes] = await Promise.all([
          authenticatedFetch(getApiUrl("/notifications")),
          authenticatedFetch(getApiUrl("/notifications/preferences")),
        ]);
        if (!cancelled && notifRes.ok) {
          setItems((await notifRes.json()) as NotificationItem[]);
        }
        if (!cancelled && prefRes.ok) {
          setPrefs((await prefRes.json()) as Preferences);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function togglePref(key: keyof Preferences) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSavedNotice(false);
    const res = await authenticatedFetch(getApiUrl("/notifications/preferences"), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: next[key] }),
    });
    if (res.ok) setSavedNotice(true);
  }

  async function markAllRead() {
    const res = await authenticatedFetch(getApiUrl("/notifications/read-all"), { method: "POST" });
    if (res.ok) {
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })),
      );
    }
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href="/sign-in?returnTo=%2Fnotifications"
        >
          {nav("signIn")}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-body">{t("description")}</p>
        </div>
        <button
          className="min-h-10 rounded-xl border border-line px-4 text-sm font-semibold text-ink"
          onClick={() => void markAllRead()}
          type="button"
        >
          {t("markAllRead")}
        </button>
      </header>

      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="text-lg font-semibold text-ink">{t("preferencesTitle")}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(
            [
              ["inAppEnabled", t("prefInApp")],
              ["emailEnabled", t("prefEmail")],
              ["pushEnabled", t("prefPush")],
              ["priceDropAlerts", t("prefPriceDrop")],
            ] as const
          ).map(([key, label]) => (
            <label className="flex min-h-10 items-center gap-2 text-sm text-ink" key={key}>
              <input checked={prefs[key]} onChange={() => void togglePref(key)} type="checkbox" />
              {label}
            </label>
          ))}
        </div>
        {savedNotice && (
          <p className="mt-2 text-xs text-verified" role="status">
            {t("preferencesSaved")}
          </p>
        )}
      </section>

      {loading ? (
        <p className="text-muted" role="status">
          {t("loading")}
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              className={`rounded-2xl border p-4 ${
                item.readAt ? "border-line bg-white" : "border-brand bg-brand-soft"
              }`}
              key={item.id}
            >
              <p className="font-semibold text-ink">{item.title}</p>
              <p className="mt-1 text-sm text-body">{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
