"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ISLAMABAD_AREAS } from "@repo/shared/constants/areas";

type Tab = "buy" | "rent" | "services";

export function SearchCard() {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const initialParams = new URLSearchParams(queryString);
  const initialMaxPrice = initialParams.get("maxPrice");
  const initialMinPrice = initialParams.get("minPrice");
  const [tab, setTab] = useState<Tab>(
    initialParams.has("category")
      ? "services"
      : initialParams.get("purpose") === "rent"
        ? "rent"
        : "buy",
  );
  const [location, setLocation] = useState(
    initialParams.get("area") ?? initialParams.get("sector") ?? "",
  );
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [type, setType] = useState(initialParams.get("type") ?? "");
  const [budget, setBudget] = useState(
    initialMaxPrice === "5000000"
      ? "5000000"
      : initialMinPrice === "5000000" && initialMaxPrice === "10000000"
        ? "10000000"
        : initialMinPrice === "10000000" && !initialMaxPrice
          ? "100000000"
          : "",
  );
  const [service, setService] = useState(initialParams.get("category") ?? "shifting");

  const matches = useMemo(
    () =>
      showSuggestions && location
        ? ISLAMABAD_AREAS.filter((area) => area.toLowerCase().includes(location.toLowerCase()))
        : [],
    [location, showSuggestions],
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams(queryString);
    params.delete("cursor");

    if (tab === "services") {
      params.set("category", service);
      params.delete("purpose");
      params.delete("type");
      if (location) params.set("area", location);
      else params.delete("area");
      params.delete("sector");
    } else {
      params.delete("category");
      params.set("purpose", tab === "buy" ? "sale" : "rent");
      if (location) params.set("area", location);
      else params.delete("area");
      params.delete("sector");
      if (type) params.set("type", type);
      else params.delete("type");
      if (budget === "5000000") {
        params.delete("minPrice");
        params.set("maxPrice", "5000000");
      } else if (budget === "10000000") {
        params.set("minPrice", "5000000");
        params.set("maxPrice", "10000000");
      } else if (budget === "100000000") {
        params.set("minPrice", "10000000");
        params.delete("maxPrice");
      } else {
        params.delete("minPrice");
        params.delete("maxPrice");
      }
    }
    router.push(`/search?${params.toString()}`);
  }

  function popularSearch(area: string) {
    router.push(`/search?purpose=sale&area=${encodeURIComponent(area)}`);
  }

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-[24px] bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.08)]">
      <div role="tablist" aria-label={t("hero.buy")} className="flex flex-wrap gap-2">
        {(["buy", "rent", "services"] as Tab[]).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={`min-h-11 rounded-full px-[22px] text-[15px] font-semibold ${tab === item ? "bg-ink text-white" : "bg-[#F2F4F7] text-ink"}`}
          >
            {t(`hero.${item}`)}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
        {tab === "services" ? (
          <>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-body">
              {t("search.serviceCategory")}
              <select
                className="min-h-12 rounded-xl border border-[#D0D5DD] px-3 text-[16px] text-ink"
                value={service}
                onChange={(event) => setService(event.target.value)}
              >
                <option value="shifting">{t("services.shiftingTitle")}</option>
                <option value="renovation">{t("services.renovationTitle")}</option>
                <option value="interior-design">{t("services.interiorTitle")}</option>
                <option value="electrician-plumber">{t("services.repairTitle")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-body">
              {t("search.sector")}
              <input
                className="min-h-12 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-[16px] text-ink"
                value={location}
                onChange={(event) => {
                  setLocation(event.target.value);
                  setShowSuggestions(true);
                }}
                placeholder={t("search.locationPlaceholder")}
              />
            </label>
          </>
        ) : (
          <>
            <label className="relative flex flex-col gap-1.5 text-[13px] font-semibold text-body md:col-span-2">
              {t("search.location")}
              <input
                className="min-h-12 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-[16px] text-ink"
                value={location}
                onChange={(event) => {
                  setLocation(event.target.value);
                  setShowSuggestions(true);
                }}
                placeholder={t("search.locationPlaceholder")}
                role="combobox"
                aria-controls="location-options"
                aria-expanded={matches.length > 0}
                aria-autocomplete="list"
              />
              {matches.length > 0 && (
                <div
                  id="location-options"
                  role="listbox"
                  className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border border-line bg-white p-1 shadow-lg"
                >
                  {matches.map((area) => (
                    <button
                      key={area}
                      type="button"
                      role="option"
                      aria-selected={location === area}
                      className="min-h-11 w-full rounded-lg px-3 text-start text-sm text-ink hover:bg-surface"
                      onClick={() => {
                        setLocation(area);
                        setShowSuggestions(false);
                      }}
                    >
                      {area}
                    </button>
                  ))}
                </div>
              )}
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-body">
              {t("search.type")}
              <select
                className="min-h-12 rounded-xl border border-[#D0D5DD] px-3 text-[16px] text-ink"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="">{t("search.anyType")}</option>
                <option value="house">{t("search.house")}</option>
                <option value="flat">{t("search.flat")}</option>
                <option value="plot">{t("search.plot")}</option>
                <option value="commercial">{t("search.commercial")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-body">
              {t("search.budget")}
              <select
                className="min-h-12 rounded-xl border border-[#D0D5DD] px-3 text-[16px] text-ink"
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
              >
                <option value="">{t("search.anyBudget")}</option>
                <option value="5000000">{t("search.under50")}</option>
                <option value="10000000">{t("search.50to100")}</option>
                <option value="100000000">{t("search.above100")}</option>
              </select>
            </label>
          </>
        )}
        <button
          type="submit"
          className="min-h-12 rounded-xl bg-brand px-7 text-[16px] font-semibold text-white hover:bg-brand-dark"
        >
          {t("search.search")}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>{t("hero.popular")}</span>
        {["F-6", "G-13", "E-11", "DHA", "Bahria Town"].map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => popularSearch(area)}
            className="min-h-11 rounded-full bg-brand-soft px-3.5 font-medium text-brand-dark"
          >
            {area}
          </button>
        ))}
      </div>
    </div>
  );
}
