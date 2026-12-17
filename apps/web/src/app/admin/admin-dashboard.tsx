"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type Tab =
  "analytics" | "users" | "listings" | "reports" | "agents" | "documents" | "categories" | "flags";

type AdminAnalytics = {
  totalUsers: number;
  newUsersLast7d: number;
  activeProperties: number;
  pendingProperties: number;
  verifiedAgents: number;
  verifiedProviders: number;
  openReports: number;
  totalServiceRequests: number;
  completedBookings: number;
};

type PendingDocument = {
  id: string;
  type: string;
  status: string;
  owner: { name: string | null; agentProfile: { agencyName: string | null } | null };
};

type AdminUser = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  roles: string[];
  status: "active" | "suspended";
};

type PendingListing = {
  id: string;
  title: string | null;
  pricePkr: number | null;
  status: string;
  flags?: Array<{ id: string; type: string; details: string }>;
};

type OpenReport = {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string | null;
};

type PendingAgent = {
  id: string;
  agencyName: string | null;
  user: { name: string | null; email: string | null };
};

type CategoryItem = {
  id: string;
  slug: string;
  nameEn: string;
  nameUr: string;
  active: boolean;
};

type FeatureFlagItem = {
  id: string;
  key: string;
  description: string | null;
  enabled: boolean;
};

export function AdminDashboard() {
  const t = useTranslations("admin");
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("analytics");
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [listings, setListings] = useState<PendingListing[]>([]);
  const [reports, setReports] = useState<OpenReport[]>([]);
  const [agents, setAgents] = useState<PendingAgent[]>([]);
  const [documents, setDocuments] = useState<PendingDocument[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [flags, setFlags] = useState<FeatureFlagItem[]>([]);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchTab() {
      try {
        const path =
          tab === "analytics"
            ? "/admin/analytics"
            : tab === "users"
              ? "/admin/users"
              : tab === "listings"
                ? "/admin/moderation/properties"
                : tab === "reports"
                  ? "/reports?status=open"
                  : tab === "agents"
                    ? "/admin/agents/pending"
                    : tab === "documents"
                      ? "/verification/moderation/documents?status=pending"
                      : tab === "categories"
                        ? "/admin/categories"
                        : "/admin/feature-flags";
        const response = await authenticatedFetch(getApiUrl(path));
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          setForbidden(true);
          return;
        }
        if (!response.ok) throw new Error("Load failed");
        setForbidden(false);
        const data = (await response.json()) as unknown;
        if (cancelled) return;
        if (tab === "analytics") setAnalytics(data as AdminAnalytics);
        else if (tab === "users") setUsers((data as { items: AdminUser[] }).items);
        else if (tab === "listings") setListings((data as { items: PendingListing[] }).items);
        else if (tab === "reports") setReports((data as { items: OpenReport[] }).items);
        else if (tab === "agents") setAgents((data as { items: PendingAgent[] }).items);
        else if (tab === "documents") setDocuments(data as PendingDocument[]);
        else if (tab === "categories") setCategories(data as CategoryItem[]);
        else setFlags(data as FeatureFlagItem[]);
      } catch {
        if (!cancelled) setActionError(t("actionFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchTab();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, t, tab, user]);

  async function runAction(path: string, method: string, body?: Record<string, unknown>) {
    setActionError(null);
    const response = await authenticatedFetch(getApiUrl(path), {
      method,
      ...(body
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        : {}),
    });
    if (!response.ok) {
      setActionError(t("actionFailed"));
      return;
    }
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  if (!user || forbidden) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-red-700" role="alert">
          {t("forbidden")}
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-body">{t("description")}</p>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist">
        {(
          [
            ["analytics", t("tabAnalytics")],
            ["users", t("tabUsers")],
            ["listings", t("tabListings")],
            ["reports", t("tabReports")],
            ["agents", t("tabAgents")],
            ["documents", t("tabDocuments")],
            ["categories", t("tabCategories")],
            ["flags", t("tabFlags")],
          ] as const
        ).map(([key, label]) => (
          <button
            aria-selected={tab === key}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              tab === key ? "bg-ink text-white" : "border border-line bg-white text-ink"
            }`}
            key={key}
            onClick={() => {
              setLoading(true);
              setTab(key);
            }}
            role="tab"
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      {actionError && (
        <p className="text-sm text-red-700" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <p className="text-muted" role="status">
          {t("loading")}
        </p>
      ) : tab === "analytics" && analytics ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[
            [t("metricUsers"), `${analytics.totalUsers} (+${analytics.newUsersLast7d} / 7d)`],
            [t("metricActiveListings"), String(analytics.activeProperties)],
            [t("metricPendingListings"), String(analytics.pendingProperties)],
            [t("metricVerifiedAgents"), String(analytics.verifiedAgents)],
            [t("metricVerifiedProviders"), String(analytics.verifiedProviders)],
            [t("metricOpenReports"), String(analytics.openReports)],
            [t("metricServiceRequests"), String(analytics.totalServiceRequests)],
            [t("metricCompletedBookings"), String(analytics.completedBookings)],
          ].map(([label, value]) => (
            <div className="rounded-2xl border border-line bg-white p-4" key={label}>
              <p className="text-xs text-muted">{label}</p>
              <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
            </div>
          ))}
        </div>
      ) : tab === "users" ? (
        <ul className="flex flex-col gap-3">
          {users.map((item) => (
            <li
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
              key={item.id}
            >
              <div>
                <p className="font-semibold text-ink">{item.name ?? item.email ?? item.id}</p>
                <p className="text-xs text-muted">
                  {item.roles.join(", ")} · {item.status}
                  {item.phone ? ` · ${item.phone}` : ""}
                </p>
              </div>
              <button
                className="min-h-10 rounded-lg border border-line px-3 text-sm font-semibold text-ink"
                onClick={() =>
                  void runAction(`/admin/users/${item.id}/status`, "PATCH", {
                    status: item.status === "active" ? "suspended" : "active",
                  })
                }
                type="button"
              >
                {item.status === "active" ? t("suspend") : t("activate")}
              </button>
            </li>
          ))}
        </ul>
      ) : tab === "listings" ? (
        listings.length === 0 ? (
          <p className="text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {listings.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={item.id}
              >
                <div>
                  <p className="font-semibold text-ink">{item.title ?? item.id}</p>
                  <p className="text-xs text-muted">PKR {item.pricePkr ?? 0}</p>
                  {item.flags && item.flags.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {item.flags.map((flag) => (
                        <li
                          className="rounded-full bg-warm-soft px-2.5 py-0.5 text-xs font-semibold text-warm-ink"
                          key={flag.id}
                        >
                          {flag.type}: {flag.details}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    className="min-h-10 rounded-lg bg-verified px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(`/admin/moderation/properties/${item.id}/approve`, "POST")
                    }
                    type="button"
                  >
                    {t("approve")}
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(`/admin/moderation/properties/${item.id}/reject`, "POST", {
                        reason: "Listing did not meet quality guidelines",
                      })
                    }
                    type="button"
                  >
                    {t("reject")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : tab === "reports" ? (
        reports.length === 0 ? (
          <p className="text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {reports.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={item.id}
              >
                <div>
                  <p className="font-semibold text-ink">
                    {item.targetType} · {item.reason}
                  </p>
                  {item.details && <p className="text-xs text-muted">{item.details}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="min-h-10 rounded-lg bg-brand px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(`/reports/${item.id}/review`, "POST", { status: "resolved" })
                    }
                    type="button"
                  >
                    {t("resolve")}
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(`/reports/${item.id}/review`, "POST", {
                        status: "resolved",
                        suspendTargetUser: true,
                      })
                    }
                    type="button"
                  >
                    {t("resolveAndSuspend")}
                  </button>
                  <button
                    className="min-h-10 rounded-lg border border-line px-3 text-sm font-semibold text-ink"
                    onClick={() =>
                      void runAction(`/reports/${item.id}/review`, "POST", { status: "dismissed" })
                    }
                    type="button"
                  >
                    {t("dismiss")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : tab === "agents" ? (
        agents.length === 0 ? (
          <p className="text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {agents.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={item.id}
              >
                <div>
                  <p className="font-semibold text-ink">{item.agencyName ?? item.user.name}</p>
                  <p className="text-xs text-muted">{item.user.email}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    className="min-h-10 rounded-lg bg-verified px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(`/admin/agents/${item.id}/verify`, "POST", {
                        status: "verified",
                      })
                    }
                    type="button"
                  >
                    {t("verify")}
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(`/admin/agents/${item.id}/verify`, "POST", {
                        status: "rejected",
                      })
                    }
                    type="button"
                  >
                    {t("reject")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : tab === "documents" ? (
        documents.length === 0 ? (
          <p className="text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {documents.map((doc) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={doc.id}
              >
                <div>
                  <p className="font-semibold text-ink">
                    {doc.owner.agentProfile?.agencyName ?? doc.owner.name ?? doc.id} · {doc.type}
                  </p>
                  <p className="text-xs text-muted">{doc.status}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="min-h-10 rounded-lg border border-line px-3 text-sm font-semibold text-ink"
                    onClick={async () => {
                      const res = await authenticatedFetch(
                        getApiUrl(`/verification/moderation/documents/${doc.id}/signed-url`),
                        { method: "POST" },
                      );
                      if (res.ok) {
                        const payload = (await res.json()) as { signedUrl: string };
                        window.open(payload.signedUrl, "_blank", "noopener,noreferrer");
                      }
                    }}
                    type="button"
                  >
                    {t("viewDocument")}
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-verified px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(
                        `/verification/moderation/documents/${doc.id}/review`,
                        "POST",
                        {
                          status: "approved",
                        },
                      )
                    }
                    type="button"
                  >
                    {t("approve")}
                  </button>
                  <button
                    className="min-h-10 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      void runAction(
                        `/verification/moderation/documents/${doc.id}/review`,
                        "POST",
                        {
                          status: "rejected",
                          reviewNote: "Document is unreadable or incomplete",
                        },
                      )
                    }
                    type="button"
                  >
                    {t("reject")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : tab === "categories" ? (
        <ul className="flex flex-col gap-3">
          {categories.map((item) => (
            <li
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
              key={item.id}
            >
              <div>
                <p className="font-semibold text-ink">
                  {item.nameEn} ({item.nameUr})
                </p>
                <p className="text-xs text-muted">{item.slug}</p>
              </div>
              <button
                className="min-h-10 rounded-lg border border-line px-3 text-sm font-semibold text-ink"
                onClick={() =>
                  void runAction(`/admin/categories/${item.id}`, "PATCH", {
                    active: !item.active,
                  })
                }
                type="button"
              >
                {item.active ? t("disable") : t("enable")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col gap-3">
          {flags.map((item) => (
            <li
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
              key={item.id}
            >
              <div>
                <p className="font-semibold text-ink">{item.key}</p>
                {item.description && <p className="text-xs text-muted">{item.description}</p>}
              </div>
              <button
                className="min-h-10 rounded-lg border border-line px-3 text-sm font-semibold text-ink"
                onClick={() =>
                  void runAction(`/admin/feature-flags/${encodeURIComponent(item.key)}`, "PUT", {
                    enabled: !item.enabled,
                  })
                }
                type="button"
              >
                {item.enabled ? t("disable") : t("enable")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
