"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { getApiUrl } from "@/lib/api-url";

type ContactRevealProps = { propertyId: string };

export function ContactReveal({ propertyId }: ContactRevealProps) {
  const t = useTranslations("propertyDetails");
  const [phone, setPhone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function reveal() {
    if (phone) {
      setPhone(null);
      return;
    }

    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch(getApiUrl(`/properties/public/${propertyId}/contact`), {
        method: "POST",
      });
      if (!response.ok) throw new Error("Contact request failed");
      const result = (await response.json()) as { phone: string };
      setPhone(result.phone);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        className="min-h-12 w-full rounded-xl border border-line px-4 font-semibold text-ink disabled:opacity-60"
        disabled={loading}
        onClick={() => void reveal()}
        type="button"
      >
        {loading ? t("loadingContact") : phone ? t("hideContact") : t("call")}
      </button>
      {phone && (
        <a className="mt-3 block text-center font-semibold text-brand" href={`tel:${phone}`}>
          {phone}
        </a>
      )}
      {failed && (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {t("contactFailed")}
        </p>
      )}
    </div>
  );
}
