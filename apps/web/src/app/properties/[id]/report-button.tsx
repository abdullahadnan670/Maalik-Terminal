"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useOptionalAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

export function ReportButton({ propertyId }: { propertyId: string }) {
  const t = useTranslations("report");
  const auth = useOptionalAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("Spam or scam");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitted" | "error" | "auth">("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth?.user) {
      setStatus("auth");
      return;
    }
    setSubmitting(true);
    setStatus("idle");
    try {
      const response = await authenticatedFetch(getApiUrl("/reports"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "property",
          targetId: propertyId,
          reason,
          ...(details.trim() ? { details: details.trim() } : {}),
        }),
      });
      if (!response.ok) throw new Error("Report failed");
      setStatus("submitted");
      setDetails("");
      setOpen(false);
    } catch {
      setStatus("error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-3">
      <button
        className="text-xs font-semibold text-muted underline hover:text-red-700"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {t("button")}
      </button>
      {open && (
        <form
          className="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-surface p-3"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink">
            {t("reasonLabel")}
            <select
              className="min-h-10 rounded-lg border border-line bg-white px-2 text-sm font-normal"
              onChange={(event) => setReason(event.target.value)}
              value={reason}
            >
              <option value="Spam or scam">{t("reasonSpam")}</option>
              <option value="Duplicate listing">{t("reasonDuplicate")}</option>
              <option value="Inaccurate details or price">{t("reasonInaccurate")}</option>
              <option value="Abusive content">{t("reasonAbuse")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink">
            {t("detailsLabel")}
            <textarea
              className="rounded-lg border border-line bg-white p-2 text-sm font-normal"
              maxLength={1000}
              onChange={(event) => setDetails(event.target.value)}
              rows={2}
              value={details}
            />
          </label>
          <button
            className="min-h-10 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? t("submitting") : t("submit")}
          </button>
        </form>
      )}
      {status === "submitted" && (
        <p className="mt-2 text-xs text-verified" role="status">
          {t("submitted")}
        </p>
      )}
      {status === "error" && (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {t("failed")}
        </p>
      )}
      {status === "auth" && (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {t("signInRequired")}
        </p>
      )}
    </div>
  );
}
