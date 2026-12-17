"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { getApiUrl } from "@/lib/api-url";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

type DocType = "cnic_front" | "cnic_back" | "license" | "other";

type VerificationDoc = {
  id: string;
  type: DocType;
  status: "uploading" | "pending" | "approved" | "rejected";
  reviewNote: string | null;
  createdAt: string;
};

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export function VerificationClient() {
  const t = useTranslations("verification");
  const nav = useTranslations("nav");
  const { user } = useAuth();
  const [docs, setDocs] = useState<VerificationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [docType, setDocType] = useState<DocType>("cnic_front");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<"idle" | "uploaded" | "error">("idle");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchDocs() {
      try {
        const response = await authenticatedFetch(getApiUrl("/verification/documents"));
        if (!response.ok) return;
        const data = (await response.json()) as VerificationDoc[];
        if (!cancelled) setDocs(data);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchDocs();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, user]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploading) return;
    if (!ALLOWED_TYPES.has(file.type) || file.size === 0 || file.size > MAX_BYTES) {
      setStatusMessage("error");
      return;
    }

    setUploading(true);
    setStatusMessage("idle");
    try {
      const initRes = await authenticatedFetch(getApiUrl("/verification/documents"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: docType,
          contentType: file.type,
          sizeBytes: file.size,
        }),
      });
      if (!initRes.ok) throw new Error("Upload init failed");
      const { document, uploadUrl } = (await initRes.json()) as {
        document: { id: string };
        uploadUrl: string;
      };

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error("S3 upload failed");

      const completeRes = await authenticatedFetch(
        getApiUrl(`/verification/documents/${document.id}/complete`),
        { method: "POST" },
      );
      if (!completeRes.ok) throw new Error("Complete failed");

      setStatusMessage("uploaded");
      setFile(null);
      setReloadKey((k) => k + 1);
    } catch {
      setStatusMessage("error");
    } finally {
      setUploading(false);
    }
  }

  function labelForType(type: DocType) {
    if (type === "cnic_front") return t("typeCnicFront");
    if (type === "cnic_back") return t("typeCnicBack");
    if (type === "license") return t("typeLicense");
    return t("typeOther");
  }

  function labelForStatus(status: VerificationDoc["status"]) {
    if (status === "approved") return t("statusApproved");
    if (status === "rejected") return t("statusRejected");
    if (status === "pending") return t("statusPending");
    return t("statusUploading");
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-body">{t("signInPrompt")}</p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white"
          href="/sign-in?returnTo=%2Fverification"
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
        onSubmit={(event) => void handleUpload(event)}
      >
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("documentType")}
          <select
            className="min-h-11 rounded-xl border border-line bg-white px-3 font-normal"
            onChange={(event) => setDocType(event.target.value as DocType)}
            value={docType}
          >
            <option value="cnic_front">{t("typeCnicFront")}</option>
            <option value="cnic_back">{t("typeCnicBack")}</option>
            <option value="license">{t("typeLicense")}</option>
            <option value="other">{t("typeOther")}</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("fileLabel")}
          <input
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="min-h-11 rounded-xl border border-line px-3 py-2 text-sm font-normal"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            required
            type="file"
          />
        </label>

        {statusMessage === "uploaded" && (
          <p className="text-sm text-verified" role="status">
            {t("uploaded")}
          </p>
        )}
        {statusMessage === "error" && (
          <p className="text-sm text-red-700" role="alert">
            {t("uploadFailed")}
          </p>
        )}

        <button
          className="min-h-11 self-start rounded-xl bg-brand px-5 font-semibold text-white disabled:opacity-60"
          disabled={uploading || !file}
          type="submit"
        >
          {uploading ? t("uploading") : t("upload")}
        </button>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-ink">{t("yourDocuments")}</h2>
        {loading ? (
          <p className="text-muted" role="status">
            {t("loading")}
          </p>
        ) : docs.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {docs.map((doc) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                key={doc.id}
              >
                <div>
                  <p className="font-semibold text-ink">{labelForType(doc.type)}</p>
                  {doc.reviewNote && <p className="mt-1 text-xs text-red-700">{doc.reviewNote}</p>}
                </div>
                <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink">
                  {labelForStatus(doc.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
