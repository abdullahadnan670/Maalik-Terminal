"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { getApiUrl } from "@/lib/api-url";
import { getFirebaseAuth } from "@/lib/firebase";
import { MapView } from "@/components/MapView";
import type { MapLocation } from "@/components/MapView";

type Purpose = "" | "sale" | "rent";
type PropertyType = "" | "house" | "flat" | "plot" | "commercial";
type AreaUnit = "" | "marla" | "kanal" | "sqft";
type Furnished = "" | "yes" | "no";
type ListingFields = {
  purpose: Purpose;
  type: PropertyType;
  title: string;
  description: string;
  pricePkr: string;
  areaValue: string;
  areaUnit: AreaUnit;
  bedrooms: string;
  bathrooms: string;
  furnished: Furnished;
  amenities: string;
  address: string;
};
type AreaOption = {
  id: string;
  name: string;
  city: string;
};
type PropertyDraft = {
  id: string;
  status: string;
  purpose: string | null;
  type: string | null;
  title: string | null;
  description: string | null;
  pricePkr: number | null;
  areaValue: number | string | null;
  areaUnit: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  furnished: boolean | null;
  amenities: string[];
  address: string | null;
  areaId: string | null;
  area: { name: string; city: string } | null;
  moderationReason: string | null;
  latitude: number | null;
  longitude: number | null;
};
type PropertiesPage = {
  items: Array<{ id: string; status: string }>;
};
type AreasPage = { items: AreaOption[] };
type ListingErrorKey =
  | "loadFailed"
  | "saveFailed"
  | "submitFailed"
  | "areaLoadFailed"
  | "basicRequired"
  | "detailsRequired"
  | "areaRequired";
type SaveStatus = "saving" | "saved" | null;

const emptyFields: ListingFields = {
  purpose: "",
  type: "",
  title: "",
  description: "",
  pricePkr: "",
  areaValue: "",
  areaUnit: "",
  bedrooms: "",
  bathrooms: "",
  furnished: "",
  amenities: "",
  address: "",
};

function toListingFields(property: Partial<PropertyDraft>): ListingFields {
  return {
    purpose: property.purpose === "sale" || property.purpose === "rent" ? property.purpose : "",
    type:
      property.type === "house" ||
      property.type === "flat" ||
      property.type === "plot" ||
      property.type === "commercial"
        ? property.type
        : "",
    title: property.title ?? "",
    description: property.description ?? "",
    pricePkr:
      property.pricePkr === null || property.pricePkr === undefined
        ? ""
        : String(property.pricePkr),
    areaValue:
      property.areaValue === null || property.areaValue === undefined
        ? ""
        : String(property.areaValue),
    areaUnit:
      property.areaUnit === "marla" || property.areaUnit === "kanal" || property.areaUnit === "sqft"
        ? property.areaUnit
        : "",
    bedrooms:
      property.bedrooms === null || property.bedrooms === undefined
        ? ""
        : String(property.bedrooms),
    bathrooms:
      property.bathrooms === null || property.bathrooms === undefined
        ? ""
        : String(property.bathrooms),
    furnished: property.furnished === true ? "yes" : property.furnished === false ? "no" : "",
    amenities: Array.isArray(property.amenities) ? property.amenities.join(", ") : "",
    address: property.address ?? "",
  };
}

function toPayload(fields: ListingFields, areaId: string | null, location: MapLocation | null) {
  const optionalNumber = (value: string, minimum: number, maximum: number, integer = false) => {
    if (!value.trim()) return null;
    const number = Number(value);
    if (
      !Number.isFinite(number) ||
      number < minimum ||
      number > maximum ||
      (integer && !Number.isInteger(number))
    ) {
      return null;
    }
    return number;
  };
  return {
    purpose: fields.purpose || null,
    type: fields.type || null,
    title: fields.title.trim() || null,
    description: fields.description.trim() || null,
    pricePkr: optionalNumber(fields.pricePkr, 1, 2_000_000_000, true),
    areaValue: optionalNumber(fields.areaValue, 0.01, 99_999_999.99),
    areaUnit: fields.areaUnit || null,
    areaId,
    bedrooms: optionalNumber(fields.bedrooms, 0, 99, true),
    bathrooms: optionalNumber(fields.bathrooms, 0, 99, true),
    furnished: fields.furnished ? fields.furnished === "yes" : null,
    amenities: fields.amenities
      .split(",")
      .map((amenity) => amenity.trim())
      .filter(Boolean),
    address: fields.address.trim() || null,
    latitude: location?.latitude ?? null,
    longitude: location?.longitude ?? null,
  };
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error("The listing request failed");
  return (await response.json()) as T;
}

export function ListingCreationForm() {
  const t = useTranslations("listingCreation");
  const router = useRouter();
  const [fields, setFields] = useState<ListingFields>(emptyFields);
  const [areaId, setAreaId] = useState<string | null>(null);
  const [areaQuery, setAreaQuery] = useState("");
  const [areas, setAreas] = useState<AreaOption[]>([]);
  const [areaSearching, setAreaSearching] = useState(false);
  const [location, setLocation] = useState<MapLocation | null>(null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(null);
  const [error, setError] = useState<ListingErrorKey | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [moderationReason, setModerationReason] = useState<string | null>(null);
  const draftIdRef = useRef<string | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revisionRef = useRef(0);

  function markChanged() {
    revisionRef.current += 1;
    setRevision(revisionRef.current);
    setSaveStatus(null);
    setError(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadDraft() {
      try {
        const auth = getFirebaseAuth();
        await auth.authStateReady();
        if (!auth.currentUser) {
          router.replace("/sign-in?returnTo=%2Fproperties%2Fnew");
          return;
        }

        const page = await parseResponse<PropertiesPage>(
          await authenticatedFetch(getApiUrl("/properties/me?limit=20"), {
            signal: controller.signal,
          }),
        );
        const resumable = page.items.find(
          (item) => item.status === "draft" || item.status === "rejected",
        );
        if (!resumable) return;

        const property = await parseResponse<PropertyDraft>(
          await authenticatedFetch(getApiUrl(`/properties/${resumable.id}`), {
            signal: controller.signal,
          }),
        );
        draftIdRef.current = property.id;
        setFields(toListingFields(property));
        setAreaId(property.areaId);
        setAreaQuery(property.area?.name ?? "");
        setModerationReason(property.moderationReason);
        if (
          property.latitude !== null &&
          property.longitude !== null &&
          property.latitude !== undefined &&
          property.longitude !== undefined
        ) {
          setLocation({
            latitude: property.latitude,
            longitude: property.longitude,
          });
        }
      } catch {
        if (!controller.signal.aborted) setError("loadFailed");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadDraft();
    return () => controller.abort();
  }, [router]);

  useEffect(() => {
    if (areaQuery.trim().length < 2 || areaId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setAreaSearching(true);
      setAreas([]);
      void authenticatedFetch(
        getApiUrl(`/areas?search=${encodeURIComponent(areaQuery.trim())}&limit=10`),
        { signal: controller.signal },
      )
        .then(parseResponse<AreasPage>)
        .then((result) => setAreas(result.items))
        .catch(() => {
          if (!controller.signal.aborted) setError("areaLoadFailed");
        })
        .finally(() => {
          if (!controller.signal.aborted) setAreaSearching(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [areaId, areaQuery]);

  function persistDraft(
    nextFields: ListingFields,
    nextAreaId: string | null,
    nextLocation: MapLocation | null,
  ): Promise<string> {
    const payload = JSON.stringify(toPayload(nextFields, nextAreaId, nextLocation));
    const operation = saveQueueRef.current.then(async () => {
      const currentId = draftIdRef.current;
      const response = await authenticatedFetch(
        getApiUrl(currentId ? `/properties/${currentId}` : "/properties"),
        {
          method: currentId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
        },
      );
      const result = await parseResponse<{ id: string }>(response);
      const id = currentId ?? result.id;
      if (!id) throw new Error("The listing response did not include an ID");
      draftIdRef.current = id;
      return id;
    });
    saveQueueRef.current = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  useEffect(() => {
    if (loading || revision === 0 || submitted) return;
    const scheduledRevision = revision;
    timerRef.current = setTimeout(() => {
      setSaveStatus("saving");
      void persistDraft(fields, areaId, location)
        .then(() => {
          if (revisionRef.current === scheduledRevision) setSaveStatus("saved");
        })
        .catch(() => {
          if (revisionRef.current === scheduledRevision) {
            setSaveStatus(null);
            setError("saveFailed");
          }
        });
    }, 700);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [areaId, fields, loading, location, revision, submitted]);

  async function saveNow(): Promise<string | null> {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setSaveStatus("saving");
    try {
      const id = await persistDraft(fields, areaId, location);
      setSaveStatus("saved");
      return id;
    } catch {
      setSaveStatus(null);
      setError("saveFailed");
      return null;
    }
  }

  async function goToNextStep() {
    if (step === 0) {
      if (
        !fields.purpose ||
        !fields.type ||
        fields.title.trim().length < 5 ||
        fields.description.trim().length < 10
      ) {
        setError("basicRequired");
        return;
      }
    }
    if (
      step === 1 &&
      (!fields.pricePkr ||
        Number(fields.pricePkr) < 1 ||
        !fields.areaValue ||
        Number(fields.areaValue) <= 0 ||
        !fields.areaUnit)
    ) {
      setError("detailsRequired");
      return;
    }
    setError(null);
    if (!(await saveNow())) return;
    setStep((current) => Math.min(current + 1, 2));
  }

  async function submitListing() {
    if (!areaId) {
      setError("areaRequired");
      return;
    }
    const id = await saveNow();
    if (!id) return;
    setError(null);
    try {
      await parseResponse(
        await authenticatedFetch(getApiUrl(`/properties/${id}/submit`), {
          method: "POST",
        }),
      );
      setSubmitted(true);
      setSaveStatus(null);
    } catch {
      setError("submitFailed");
    }
  }

  function updateField<Key extends keyof ListingFields>(key: Key, value: ListingFields[Key]) {
    setFields((current) => ({ ...current, [key]: value }));
    markChanged();
  }

  function updateAreaQuery(value: string) {
    setAreaQuery(value);
    setAreaId(null);
    setAreas([]);
    setAreaSearching(false);
    markChanged();
  }

  if (loading) {
    return <p className="py-12 text-center text-sm text-muted">{t("loading")}</p>;
  }

  const inputClass =
    "mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 font-normal text-ink";
  const labelClass = "block text-sm font-semibold text-ink";

  return (
    <section className="rounded-3xl border border-line bg-white p-5 shadow-sm sm:p-8">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t("title")}</h1>
      <p className="mt-2 text-sm text-muted">{t("description")}</p>

      <div className="mt-6">
        <p className="text-sm font-semibold text-ink" aria-live="polite">
          {t("stepLabel", { current: step + 1, total: 3 })}
        </p>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-surface"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={step + 1}
          aria-label={t("progress")}
        >
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${((step + 1) / 3) * 100}%` }}
          />
        </div>
      </div>

      {error && (
        <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          {t(error)}
        </p>
      )}
      {saveStatus && (
        <p className="mt-4 text-sm text-muted" role="status">
          {saveStatus === "saving" ? t("saving") : t("saved")}
        </p>
      )}
      {submitted && (
        <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
          {t("submitted")}
        </p>
      )}
      {moderationReason && (
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="status">
          <strong>{t("rejectionReason")}</strong> {moderationReason}
        </p>
      )}

      {!submitted && (
        <div className="mt-7 space-y-5">
          {step === 0 && (
            <>
              <label className={labelClass} htmlFor="listing-purpose">
                {t("purpose")}
                <select
                  className={inputClass}
                  id="listing-purpose"
                  onChange={(event) => updateField("purpose", event.target.value as Purpose)}
                  value={fields.purpose}
                >
                  <option value="">{t("choose")}</option>
                  <option value="sale">{t("sale")}</option>
                  <option value="rent">{t("rent")}</option>
                </select>
              </label>
              <label className={labelClass} htmlFor="listing-type">
                {t("type")}
                <select
                  className={inputClass}
                  id="listing-type"
                  onChange={(event) => updateField("type", event.target.value as PropertyType)}
                  value={fields.type}
                >
                  <option value="">{t("choose")}</option>
                  <option value="house">{t("house")}</option>
                  <option value="flat">{t("flat")}</option>
                  <option value="plot">{t("plot")}</option>
                  <option value="commercial">{t("commercial")}</option>
                </select>
              </label>
              <label className={labelClass} htmlFor="listing-title">
                {t("listingTitle")}
                <input
                  className={inputClass}
                  id="listing-title"
                  maxLength={120}
                  onChange={(event) => updateField("title", event.target.value)}
                  value={fields.title}
                />
              </label>
              <label className={labelClass} htmlFor="listing-description">
                {t("listingDescription")}
                <textarea
                  className={`${inputClass} min-h-32 py-3`}
                  id="listing-description"
                  maxLength={5000}
                  onChange={(event) => updateField("description", event.target.value)}
                  value={fields.description}
                />
              </label>
            </>
          )}

          {step === 1 && (
            <>
              <label className={labelClass} htmlFor="listing-price">
                {t("price")}
                <input
                  className={inputClass}
                  id="listing-price"
                  inputMode="numeric"
                  min={1}
                  onChange={(event) => updateField("pricePkr", event.target.value)}
                  type="number"
                  value={fields.pricePkr}
                />
              </label>
              <div className="grid gap-5 sm:grid-cols-[1fr_1fr]">
                <label className={labelClass} htmlFor="listing-area-value">
                  {t("areaSize")}
                  <input
                    className={inputClass}
                    id="listing-area-value"
                    min="0.01"
                    onChange={(event) => updateField("areaValue", event.target.value)}
                    step="0.01"
                    type="number"
                    value={fields.areaValue}
                  />
                </label>
                <label className={labelClass} htmlFor="listing-area-unit">
                  {t("areaUnit")}
                  <select
                    className={inputClass}
                    id="listing-area-unit"
                    onChange={(event) => updateField("areaUnit", event.target.value as AreaUnit)}
                    value={fields.areaUnit}
                  >
                    <option value="">{t("choose")}</option>
                    <option value="marla">{t("marla")}</option>
                    <option value="kanal">{t("kanal")}</option>
                    <option value="sqft">{t("sqft")}</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={labelClass} htmlFor="listing-bedrooms">
                  {t("bedrooms")}
                  <input
                    className={inputClass}
                    id="listing-bedrooms"
                    min={0}
                    onChange={(event) => updateField("bedrooms", event.target.value)}
                    type="number"
                    value={fields.bedrooms}
                  />
                </label>
                <label className={labelClass} htmlFor="listing-bathrooms">
                  {t("bathrooms")}
                  <input
                    className={inputClass}
                    id="listing-bathrooms"
                    min={0}
                    onChange={(event) => updateField("bathrooms", event.target.value)}
                    type="number"
                    value={fields.bathrooms}
                  />
                </label>
              </div>
              <label className={labelClass} htmlFor="listing-furnished">
                {t("furnished")}
                <select
                  className={inputClass}
                  id="listing-furnished"
                  onChange={(event) => updateField("furnished", event.target.value as Furnished)}
                  value={fields.furnished}
                >
                  <option value="">{t("choose")}</option>
                  <option value="yes">{t("yes")}</option>
                  <option value="no">{t("no")}</option>
                </select>
              </label>
              <label className={labelClass} htmlFor="listing-amenities">
                {t("amenities")}
                <input
                  className={inputClass}
                  id="listing-amenities"
                  onChange={(event) => updateField("amenities", event.target.value)}
                  value={fields.amenities}
                />
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <label className={labelClass} htmlFor="listing-area">
                {t("area")}
                <input
                  aria-autocomplete="list"
                  aria-controls="listing-area-options"
                  aria-expanded={areaSearching || areas.length > 0}
                  autoComplete="off"
                  className={inputClass}
                  id="listing-area"
                  onChange={(event) => updateAreaQuery(event.target.value)}
                  placeholder={t("areaPlaceholder")}
                  role="combobox"
                  value={areaQuery}
                />
              </label>
              {(areaSearching || areas.length > 0) && (
                <ul
                  className="-mt-3 overflow-hidden rounded-xl border border-line bg-white shadow-sm"
                  id="listing-area-options"
                  role="listbox"
                >
                  {areaSearching && (
                    <li className="px-4 py-3 text-sm text-muted">{t("searchingAreas")}</li>
                  )}
                  {areas.map((area) => (
                    <li key={area.id} role="presentation">
                      <button
                        aria-selected={areaId === area.id}
                        className="min-h-11 w-full px-4 py-2 text-left text-sm hover:bg-surface"
                        onClick={() => {
                          setAreaId(area.id);
                          setAreaQuery(area.name);
                          setAreas([]);
                          markChanged();
                        }}
                        role="option"
                        type="button"
                      >
                        {area.name}, {area.city}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {areaId && <p className="-mt-3 text-sm text-emerald-700">{t("areaSelected")}</p>}
              <p className="text-sm text-muted">{t("mapPrompt")}</p>
              <MapView
                className="h-[320px] sm:h-[380px]"
                onLocationChange={setLocationAndSave}
                selectedLocation={location}
              />
              {location && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                  <span>
                    {t("pinSelected", {
                      latitude: location.latitude.toFixed(5),
                      longitude: location.longitude.toFixed(5),
                    })}
                  </span>
                  <button
                    className="min-h-11 rounded-full border border-line px-4 font-semibold text-ink"
                    onClick={() => setLocationAndSave(null)}
                    type="button"
                  >
                    {t("clearPin")}
                  </button>
                </div>
              )}
              <label className={labelClass} htmlFor="listing-address">
                {t("address")}
                <input
                  className={inputClass}
                  id="listing-address"
                  maxLength={500}
                  onChange={(event) => updateField("address", event.target.value)}
                  value={fields.address}
                />
              </label>
            </>
          )}

          <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-5">
            <button
              className="min-h-12 rounded-full border border-line px-6 font-semibold text-ink disabled:invisible"
              disabled={step === 0}
              onClick={() => {
                setError(null);
                setStep((current) => Math.max(current - 1, 0));
              }}
              type="button"
            >
              {t("back")}
            </button>
            {step < 2 ? (
              <button
                className="min-h-12 rounded-full bg-ink px-6 font-semibold text-white disabled:opacity-60"
                onClick={() => void goToNextStep()}
                type="button"
              >
                {t("next")}
              </button>
            ) : (
              <button
                className="min-h-12 rounded-full bg-ink px-6 font-semibold text-white disabled:opacity-60"
                onClick={() => void submitListing()}
                type="button"
              >
                {t("submit")}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );

  function setLocationAndSave(nextLocation: MapLocation | null) {
    setLocation(
      nextLocation
        ? {
            latitude: Number(nextLocation.latitude.toFixed(7)),
            longitude: Number(nextLocation.longitude.toFixed(7)),
          }
        : null,
    );
    markChanged();
  }
}
