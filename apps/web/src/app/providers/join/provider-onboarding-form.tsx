"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type ServiceCategory = {
  id: string;
  slug: string;
  nameEn: string;
  nameUr: string;
};

type ProviderProfile = {
  id: string;
  businessName: string;
  categories: string[];
  bio: string | null;
  serviceAreas: string[];
  verificationStatus: string;
};

export function ProviderOnboardingForm() {
  const t = useTranslations("providers");
  const nav = useTranslations("nav");
  const locale = useLocale();
  const { user } = useAuth();

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [businessName, setBusinessName] = useState("");
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(["electrician"]);
  const [areasText, setAreasText] = useState("F-10, F-11, G-13");
  const [bio, setBio] = useState("");
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const catRes = await fetch(getApiUrl("/service-categories"));
        if (catRes.ok && !cancelled) {
          setCategories((await catRes.json()) as ServiceCategory[]);
        }
        if (user) {
          const meRes = await authenticatedFetch(getApiUrl("/providers/me"));
          if (meRes.ok && !cancelled) {
            const profile = (await meRes.json()) as ProviderProfile | null;
            if (profile) {
              setBusinessName(profile.businessName);
              setSelectedSlugs(profile.categories);
              setAreasText(profile.serviceAreas.join(", "));
              setBio(profile.bio ?? "");
              setVerificationStatus(profile.verificationStatus);
            }
          }
        }
      } catch {
        // Non-blocking initial load
      }
    }
    void loadData();
    return () => {
      cancelled = true;
    };
  }, [user]);

  function toggleCategory(slug: string) {
    setSelectedSlugs((current) =>
      current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serviceAreas = areasText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!businessName.trim() || selectedSlugs.length === 0 || serviceAreas.length === 0) {
      setStatus("error");
      return;
    }

    setSubmitting(true);
    setStatus("idle");
    try {
      const response = await authenticatedFetch(getApiUrl("/providers/apply"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: businessName.trim(),
          categories: selectedSlugs,
          serviceAreas,
          ...(bio.trim() ? { bio: bio.trim() } : {}),
        }),
      });
      if (!response.ok) throw new Error("Apply failed");
      const saved = (await response.json()) as ProviderProfile;
      setVerificationStatus(saved.verificationStatus);
      setStatus("saved");
    } catch {
      setStatus("error");
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("joinTitle")}</h1>
        <p className="mt-2 text-body">{t("signInPrompt")}</p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href="/sign-in?returnTo=%2Fproviders%2Fjoin"
        >
          {nav("signIn")}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("joinTitle")}</h1>
        <p className="mt-1 text-body">{t("joinDescription")}</p>
        {verificationStatus && (
          <p className="mt-2 inline-block rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink">
            {verificationStatus}
          </p>
        )}
      </header>

      <form
        className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("businessName")}
          <input
            className="min-h-11 rounded-xl border border-line px-3 font-normal"
            maxLength={120}
            onChange={(event) => setBusinessName(event.target.value)}
            required
            value={businessName}
          />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-ink">{t("categories")}</legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const active = selectedSlugs.includes(cat.slug);
              return (
                <button
                  aria-pressed={active}
                  className={`min-h-10 rounded-full px-4 text-sm font-medium ${
                    active ? "bg-brand text-white" : "border border-line bg-white text-ink"
                  }`}
                  key={cat.slug}
                  onClick={() => toggleCategory(cat.slug)}
                  type="button"
                >
                  {locale === "ur" ? cat.nameUr : cat.nameEn}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("serviceAreas")}
          <input
            className="min-h-11 rounded-xl border border-line px-3 font-normal"
            onChange={(event) => setAreasText(event.target.value)}
            required
            value={areasText}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("bio")}
          <textarea
            className="rounded-xl border border-line p-3 font-normal"
            maxLength={1000}
            onChange={(event) => setBio(event.target.value)}
            rows={3}
            value={bio}
          />
        </label>

        {status === "saved" && (
          <p className="text-sm text-verified" role="status">
            {t("saved")}{" "}
            <Link className="underline" href="/verification">
              {t("verifyLink")}
            </Link>
          </p>
        )}
        {status === "error" && (
          <p className="text-sm text-red-700" role="alert">
            {t("saveFailed")}
          </p>
        )}

        <button
          className="min-h-11 self-start rounded-xl bg-brand px-5 font-semibold text-white disabled:opacity-60"
          disabled={submitting}
          type="submit"
        >
          {submitting ? t("submitting") : t("submit")}
        </button>
      </form>
    </section>
  );
}
