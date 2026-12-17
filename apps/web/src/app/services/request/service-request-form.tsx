"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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

type MyRequest = {
  id: string;
  description: string;
  areaName: string;
  status: string;
  preferredDate: string;
  category: { slug: string; nameEn: string; nameUr: string };
};

export function ServiceRequestForm() {
  const t = useTranslations("serviceRequest");
  const nav = useTranslations("nav");
  const locale = useLocale();
  const { user } = useAuth();
  const searchParams = useSearchParams();

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [myRequests, setMyRequests] = useState<MyRequest[]>([]);
  const [categorySlug, setCategorySlug] = useState(searchParams.get("category") ?? "electrician");
  const [areaName, setAreaName] = useState(searchParams.get("area") ?? "F-11");
  const [address, setAddress] = useState(searchParams.get("address") ?? "");
  const [preferredDate, setPreferredDate] = useState("");
  const [budgetPkr, setBudgetPkr] = useState("");
  const [description, setDescription] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  // Category-specific details (P3-01 shifting, P3-02 renovation, P3-03 interior-design)
  const [toAddress, setToAddress] = useState("");
  const [vehicleSize, setVehicleSize] = useState<"suzuki" | "shehzore" | "mazda" | "container">(
    "shehzore",
  );
  const [inventoryText, setInventoryText] = useState("Sofa set, 2 Beds, Fridge, Washing machine");
  const [timelineWeeks, setTimelineWeeks] = useState("4");
  const [roomCount, setRoomCount] = useState("3");
  const [pricingModel, setPricingModel] = useState<"package" | "per_room">("per_room");
  const [submitting, setSubmitting] = useState(false);
  const [notifiedCount, setNotifiedCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const propertyId = searchParams.get("propertyId");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const catRes = await fetch(getApiUrl("/service-categories"));
        if (catRes.ok && !cancelled) {
          setCategories((await catRes.json()) as ServiceCategory[]);
        }
        if (user) {
          const mineRes = await authenticatedFetch(getApiUrl("/service-requests/mine"));
          if (mineRes.ok && !cancelled) {
            const data = (await mineRes.json()) as { items: MyRequest[] };
            setMyRequests(data.items);
          }
        }
      } catch {
        // Non-blocking
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !preferredDate) return;

    setSubmitting(true);
    setFailed(false);
    setNotifiedCount(null);
    try {
      const photoKeys: string[] = [];
      if (photoFile) {
        const upRes = await authenticatedFetch(getApiUrl("/service-requests/upload-url"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentType: photoFile.type, sizeBytes: photoFile.size }),
        });
        if (!upRes.ok) throw new Error("Upload URL failed");
        const { key, uploadUrl } = (await upRes.json()) as { key: string; uploadUrl: string };
        const putRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": photoFile.type },
          body: photoFile,
        });
        if (!putRes.ok) throw new Error("Photo upload failed");
        photoKeys.push(key);
      }

      let details: Record<string, unknown> | undefined;
      if (categorySlug === "shifting") {
        details = {
          fromAddress: address.trim(),
          toAddress: toAddress.trim() || address.trim(),
          fromFloor: 0,
          toFloor: 0,
          fromHasLift: false,
          toHasLift: false,
          vehicleSize,
          inventoryChecklist: inventoryText
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          packingRequired: true,
        };
      } else if (categorySlug === "renovation") {
        const budget = budgetPkr.trim() ? Number(budgetPkr) : 250000;
        details = {
          scope: ["painting", "kitchen"],
          budgetMinPkr: Math.max(1000, Math.round(budget * 0.8)),
          budgetMaxPkr: Math.max(1000, Math.round(budget * 1.2)),
          timelineWeeks: Math.max(1, Number(timelineWeeks) || 4),
          siteVisitRequested: true,
        };
      } else if (categorySlug === "interior-design") {
        const count = Math.max(1, Number(roomCount) || 2);
        details = {
          pricingModel,
          roomCount: count,
          rooms: Array.from({ length: count }, (_, idx) => `Room ${idx + 1}`),
          consultationMode: "on_site",
        };
      }

      const response = await authenticatedFetch(getApiUrl("/service-requests"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categorySlug,
          ...(propertyId ? { propertyId } : {}),
          areaName: areaName.trim(),
          address: address.trim(),
          preferredDate: new Date(preferredDate).toISOString(),
          ...(budgetPkr.trim() ? { budgetPkr: Number(budgetPkr) } : {}),
          description: description.trim(),
          photoKeys,
          ...(details ? { details } : {}),
        }),
      });
      if (!response.ok) throw new Error("Create request failed");
      const created = (await response.json()) as { notifiedProviderCount: number };
      setNotifiedCount(created.notifiedProviderCount);
      setDescription("");
      setPhotoFile(null);
      setReloadKey((k) => k + 1);
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-body">{t("signInPrompt")}</p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href="/sign-in?returnTo=%2Fservices%2Frequest"
        >
          {nav("signIn")}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-body">{t("description")}</p>
      </header>

      <form
        className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("category")}
          <select
            className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
            onChange={(event) => setCategorySlug(event.target.value)}
            value={categorySlug}
          >
            {categories.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {locale === "ur" ? cat.nameUr : cat.nameEn}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            {t("area")}
            <input
              className="min-h-11 rounded-xl border border-line px-3 font-normal"
              maxLength={80}
              onChange={(event) => setAreaName(event.target.value)}
              required
              value={areaName}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            {t("preferredDate")}
            <input
              className="min-h-11 rounded-xl border border-line px-3 font-normal"
              onChange={(event) => setPreferredDate(event.target.value)}
              required
              type="datetime-local"
              value={preferredDate}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("address")}
          <input
            className="min-h-11 rounded-xl border border-line px-3 font-normal"
            maxLength={500}
            onChange={(event) => setAddress(event.target.value)}
            required
            value={address}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("budget")}
          <input
            className="min-h-11 rounded-xl border border-line px-3 font-normal"
            min="100"
            onChange={(event) => setBudgetPkr(event.target.value)}
            type="number"
            value={budgetPkr}
          />
        </label>

        {categorySlug === "shifting" && (
          <div className="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink sm:col-span-2">
              {t("toAddress")}
              <input
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
                onChange={(event) => setToAddress(event.target.value)}
                required
                value={toAddress}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
              {t("vehicleSize")}
              <select
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
                onChange={(event) =>
                  setVehicleSize(
                    event.target.value as "suzuki" | "shehzore" | "mazda" | "container",
                  )
                }
                value={vehicleSize}
              >
                <option value="suzuki">Suzuki Pickup</option>
                <option value="shehzore">Shehzore</option>
                <option value="mazda">Mazda Truck</option>
                <option value="container">Container</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
              {t("inventory")}
              <input
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
                onChange={(event) => setInventoryText(event.target.value)}
                required
                value={inventoryText}
              />
            </label>
          </div>
        )}

        {categorySlug === "renovation" && (
          <div className="rounded-xl border border-line bg-surface p-4">
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
              {t("timelineWeeks")}
              <input
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
                max="104"
                min="1"
                onChange={(event) => setTimelineWeeks(event.target.value)}
                type="number"
                value={timelineWeeks}
              />
            </label>
          </div>
        )}

        {categorySlug === "interior-design" && (
          <div className="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
              {t("pricingModel")}
              <select
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
                onChange={(event) => setPricingModel(event.target.value as "package" | "per_room")}
                value={pricingModel}
              >
                <option value="per_room">{t("perRoom")}</option>
                <option value="package">{t("fullPackage")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
              {t("roomCount")}
              <input
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
                max="30"
                min="1"
                onChange={(event) => setRoomCount(event.target.value)}
                type="number"
                value={roomCount}
              />
            </label>
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("issueDescription")}
          <textarea
            className="rounded-xl border border-line p-3 font-normal"
            maxLength={2000}
            minLength={10}
            onChange={(event) => setDescription(event.target.value)}
            required
            rows={4}
            value={description}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("photos")}
          <input
            accept="image/jpeg,image/png,image/webp"
            className="min-h-11 rounded-xl border border-line px-3 py-2 text-sm font-normal"
            onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)}
            type="file"
          />
        </label>

        {notifiedCount !== null && (
          <p className="text-sm text-verified" role="status">
            {t("submitted", { count: notifiedCount })}
          </p>
        )}
        {failed && (
          <p className="text-sm text-red-700" role="alert">
            {t("failed")}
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

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-ink">{t("myRequests")}</h2>
        {myRequests.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {myRequests.map((req) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={req.id}
              >
                <div>
                  <p className="font-semibold text-ink">
                    {locale === "ur" ? req.category.nameUr : req.category.nameEn} · {req.areaName}
                  </p>
                  <p className="mt-1 text-sm text-body">{req.description}</p>
                </div>
                <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink">
                  {req.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
