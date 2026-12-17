"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type DashboardData = {
  profile: {
    id: string;
    businessName: string;
    verificationStatus: string;
    serviceAreas: string[];
  };
  stats: {
    openLeadsCount: number;
    quotesSentCount: number;
    activeBookingsCount: number;
    completedBookingsCount: number;
    avgResponseMinutes: number | null;
    ratingAvg: number;
    ratingCount: number;
  };
  leads: Array<{
    id: string;
    areaName: string;
    address: string;
    description: string;
    budgetPkr: number | null;
    category: { slug: string; nameEn: string; nameUr: string };
  }>;
  bookings: Array<{
    id: string;
    status: string;
    scheduledAt: string;
    quote: { pricePkr: number };
    serviceRequest: {
      id: string;
      areaName: string;
      address: string;
      category: { slug: string; nameEn: string; nameUr: string };
    };
  }>;
};

function getDefaultValidUntilIso(): string {
  const date = new Date();
  date.setDate(date.getDate() + 3);
  return date.toISOString();
}

export function ProviderDashboardClient() {
  const t = useTranslations("providerDashboard");
  const nav = useTranslations("nav");
  const locale = useLocale();
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notProvider, setNotProvider] = useState(false);
  const [quotePrices, setQuotePrices] = useState<Record<string, string>>({});
  const [quoteMessages, setQuoteMessages] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchDashboard() {
      try {
        const res = await authenticatedFetch(getApiUrl("/providers/dashboard"));
        if (cancelled) return;
        if (res.status === 404) {
          setNotProvider(true);
          return;
        }
        if (res.ok) {
          setData((await res.json()) as DashboardData);
          setNotProvider(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchDashboard();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, user]);

  async function sendQuote(requestId: string) {
    const price = Number(quotePrices[requestId]);
    const message = (quoteMessages[requestId] ?? "").trim();
    if (!Number.isFinite(price) || price < 100 || message.length < 5) return;

    const validUntil = getDefaultValidUntilIso();
    const res = await authenticatedFetch(getApiUrl(`/service-requests/${requestId}/quotes`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pricePkr: Math.round(price), message, validUntil }),
    });
    if (res.ok) {
      setNotice(t("quoteSent"));
      setReloadKey((k) => k + 1);
    }
  }

  async function updateBooking(bookingId: string, action: "start" | "complete") {
    const res = await authenticatedFetch(getApiUrl(`/bookings/${bookingId}/${action}`), {
      method: "POST",
    });
    if (res.ok) {
      setReloadKey((k) => k + 1);
    }
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href="/sign-in?returnTo=%2Fproviders%2Fdashboard"
        >
          {nav("signIn")}
        </Link>
      </section>
    );
  }

  if (loading) {
    return (
      <p className="text-muted" role="status">
        {t("loading")}
      </p>
    );
  }

  if (notProvider || !data) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-body">{t("notProvider")}</p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href="/providers/join"
        >
          {t("joinLink")}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">{data.profile.businessName}</h1>
        <p className="mt-1 text-sm text-muted">
          {data.profile.verificationStatus} · {data.profile.serviceAreas.join(" · ")}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [t("statLeads"), String(data.stats.openLeadsCount)],
          [t("statBookings"), String(data.stats.activeBookingsCount)],
          [
            t("statResponse"),
            data.stats.avgResponseMinutes === null ? "—" : `${data.stats.avgResponseMinutes} min`,
          ],
          [t("statRating"), `${data.stats.ratingAvg.toFixed(1)} (${data.stats.ratingCount})`],
        ].map(([label, val]) => (
          <div className="rounded-2xl border border-line bg-white p-4" key={label}>
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{val}</p>
          </div>
        ))}
      </div>

      {notice && (
        <p className="text-sm text-verified" role="status">
          {notice}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-ink">{t("leadsTitle")}</h2>
        {data.leads.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-muted">{t("noLeads")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.leads.map((lead) => (
              <li className="rounded-2xl border border-line bg-white p-4" key={lead.id}>
                <p className="font-semibold text-ink">
                  {locale === "ur" ? lead.category.nameUr : lead.category.nameEn} · {lead.areaName}
                </p>
                <p className="mt-1 text-sm text-body">{lead.description}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    className="min-h-10 w-36 rounded-lg border border-line px-2.5 text-sm"
                    min="100"
                    onChange={(event) =>
                      setQuotePrices((prev) => ({ ...prev, [lead.id]: event.target.value }))
                    }
                    placeholder={t("pricePlaceholder")}
                    type="number"
                    value={quotePrices[lead.id] ?? ""}
                  />
                  <input
                    className="min-h-10 flex-1 rounded-lg border border-line px-2.5 text-sm"
                    onChange={(event) =>
                      setQuoteMessages((prev) => ({ ...prev, [lead.id]: event.target.value }))
                    }
                    placeholder={t("quoteNotePlaceholder")}
                    value={quoteMessages[lead.id] ?? ""}
                  />
                  <button
                    className="min-h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-white"
                    onClick={() => void sendQuote(lead.id)}
                    type="button"
                  >
                    {t("sendQuote")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-ink">{t("bookingsTitle")}</h2>
        {data.bookings.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-muted">
            {t("noBookings")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.bookings.map((booking) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={booking.id}
              >
                <div>
                  <p className="font-semibold text-ink">
                    {locale === "ur"
                      ? booking.serviceRequest.category.nameUr
                      : booking.serviceRequest.category.nameEn}{" "}
                    · {booking.serviceRequest.areaName}
                  </p>
                  <p className="text-xs text-muted">
                    PKR {booking.quote.pricePkr} · {booking.status}
                  </p>
                </div>
                <div className="flex gap-2">
                  {booking.status === "scheduled" && (
                    <button
                      className="min-h-10 rounded-lg bg-brand px-3 text-sm font-semibold text-white"
                      onClick={() => void updateBooking(booking.id, "start")}
                      type="button"
                    >
                      {t("startJob")}
                    </button>
                  )}
                  {booking.status === "in_progress" && (
                    <button
                      className="min-h-10 rounded-lg bg-verified px-3 text-sm font-semibold text-white"
                      onClick={() => void updateBooking(booking.id, "complete")}
                      type="button"
                    >
                      {t("completeJob")}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
