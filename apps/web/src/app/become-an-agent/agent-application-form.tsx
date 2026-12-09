"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { getApiUrl } from "@/lib/api-url";
import { getFirebaseAuth } from "@/lib/firebase";

type AgentApplication = {
  id: string;
  agencyName: string | null;
  bio: string | null;
  areasServed: string[];
  verificationStatus: "none" | "pending" | "verified" | "rejected";
  verifiedAt: string | null;
};

type ApplicationErrorKey = "loadFailed" | "submitFailed";

async function getApplicationResponse(response: Response): Promise<AgentApplication | null> {
  if (!response.ok) throw new Error("The application request failed");
  return (await response.json()) as AgentApplication | null;
}

export function AgentApplicationForm() {
  const t = useTranslations("agentApplication");
  const router = useRouter();
  const [application, setApplication] = useState<AgentApplication | null>(null);
  const [agencyName, setAgencyName] = useState("");
  const [bio, setBio] = useState("");
  const [areasText, setAreasText] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ApplicationErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const applicationChanged = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadApplication() {
      try {
        const auth = getFirebaseAuth();
        await auth.authStateReady();
        if (!auth.currentUser) {
          router.replace("/sign-in?returnTo=%2Fbecome-an-agent");
          return;
        }
        const response = await authenticatedFetch(getApiUrl("/agents/me"), {
          signal: controller.signal,
        });
        const currentApplication = await getApplicationResponse(response);
        if (applicationChanged.current) return;
        setApplication(currentApplication);
        setAgencyName(currentApplication?.agencyName ?? "");
        setBio(currentApplication?.bio ?? "");
        setAreasText(currentApplication?.areasServed.join(", ") ?? "");
      } catch {
        if (!controller.signal.aborted) setError("loadFailed");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadApplication();
    return () => controller.abort();
  }, [router]);

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applicationChanged.current = true;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const areasServed = areasText
      .split(",")
      .map((area) => area.trim())
      .filter(Boolean);

    try {
      const response = await authenticatedFetch(getApiUrl("/agents/apply"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agencyName: agencyName.trim() || null,
          bio: bio.trim() || null,
          areasServed,
        }),
      });
      const nextApplication = await getApplicationResponse(response);
      if (!nextApplication) throw new Error("The application response was empty");
      setApplication(nextApplication);
      setNotice(t("submitted"));
    } catch {
      setError("submitFailed");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="py-12 text-center text-sm text-muted">{t("loading")}</p>;
  }

  const isVerified = application?.verificationStatus === "verified";
  const isPending = application?.verificationStatus === "pending";
  const isRejected = application?.verificationStatus === "rejected";

  return (
    <section className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t("title")}</h1>
      <p className="mt-2 text-sm text-muted">{t("description")}</p>

      {error && (
        <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {t(error)}
        </p>
      )}
      {notice && (
        <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
          {notice}
        </p>
      )}
      {application && (
        <p className="mt-5 rounded-xl bg-surface p-3 text-sm text-ink" role="status">
          {isVerified
            ? t("verified")
            : isPending
              ? t("pending")
              : isRejected
                ? t("rejected")
                : t("description")}
        </p>
      )}

      <form className="mt-7 space-y-5" onSubmit={(event) => void submitApplication(event)}>
        <label className="block text-sm font-semibold text-ink" htmlFor="agency-name">
          {t("agencyName")}
          <input
            className="mt-2 min-h-12 w-full rounded-xl border border-line px-4 font-normal disabled:bg-surface"
            disabled={isVerified || submitting}
            id="agency-name"
            maxLength={120}
            onChange={(event) => {
              applicationChanged.current = true;
              setAgencyName(event.currentTarget.value);
            }}
            value={agencyName}
          />
        </label>

        <label className="block text-sm font-semibold text-ink" htmlFor="agent-bio">
          {t("bio")}
          <textarea
            className="mt-2 min-h-28 w-full rounded-xl border border-line p-4 font-normal disabled:bg-surface"
            disabled={isVerified || submitting}
            id="agent-bio"
            maxLength={2000}
            onChange={(event) => {
              applicationChanged.current = true;
              setBio(event.currentTarget.value);
            }}
            value={bio}
          />
        </label>

        <label className="block text-sm font-semibold text-ink" htmlFor="areas-served">
          {t("areasServed")}
          <textarea
            className="mt-2 min-h-24 w-full rounded-xl border border-line p-4 font-normal disabled:bg-surface"
            disabled={isVerified || submitting}
            id="areas-served"
            onChange={(event) => {
              applicationChanged.current = true;
              setAreasText(event.currentTarget.value);
            }}
            required
            value={areasText}
          />
          <span className="mt-1 block text-xs font-normal text-muted">{t("areasHint")}</span>
        </label>

        {!isVerified && (
          <button
            className="min-h-12 rounded-full bg-ink px-6 font-semibold text-white disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? t("submitting") : isPending ? t("update") : t("submit")}
          </button>
        )}
      </form>
    </section>
  );
}
