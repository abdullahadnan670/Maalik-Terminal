"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { getApiUrl } from "@/lib/api-url";
import { getFirebaseAuth } from "@/lib/firebase";

type UserProfile = {
  id: string;
  email: string | null;
  name: string | null;
  phone: string | null;
  avatarUrl: string | null;
  language: "en" | "ur";
  deletionRequestedAt: string | null;
};

type ProfileErrorKey = "avatarFailed" | "deletionFailed" | "loadFailed" | "saveFailed";

async function getProfileResponse(response: Response): Promise<UserProfile> {
  if (!response.ok) throw new Error("The profile request failed");
  return (await response.json()) as UserProfile;
}

export function ProfileForm() {
  const t = useTranslations("profile");
  const languageText = useTranslations("language");
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState<"en" | "ur">("en");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<ProfileErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const profileChanged = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadProfile() {
      try {
        const auth = getFirebaseAuth();
        await auth.authStateReady();
        if (!auth.currentUser) {
          router.replace("/sign-in?returnTo=%2Fprofile");
          return;
        }
        const response = await authenticatedFetch(getApiUrl("/users/me"), {
          signal: controller.signal,
        });
        const nextProfile = await getProfileResponse(response);
        if (profileChanged.current) return;
        setProfile(nextProfile);
        setName(nextProfile.name ?? "");
        setPhone(nextProfile.phone ?? "");
        setLanguage(nextProfile.language);
      } catch {
        if (!controller.signal.aborted) setError("loadFailed");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, [router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    profileChanged.current = true;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await authenticatedFetch(getApiUrl("/users/me"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone.trim() || null, language }),
      });
      const updatedProfile = await getProfileResponse(response);
      setProfile(updatedProfile);
      document.cookie = `locale=${language}; path=/; max-age=31536000; SameSite=Lax`;
      setNotice(t("saved"));
      router.refresh();
    } catch {
      setError("saveFailed");
    } finally {
      setSaving(false);
    }
  }

  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    profileChanged.current = true;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await authenticatedFetch(getApiUrl("/users/me/avatar"), {
        method: "POST",
        body: formData,
      });
      const updatedProfile = await getProfileResponse(response);
      setProfile(updatedProfile);
      setNotice(t("avatarSaved"));
    } catch {
      setError("avatarFailed");
    } finally {
      setUploading(false);
    }
  }

  async function requestDeletion() {
    if (!window.confirm(t("confirmDeletion"))) return;

    profileChanged.current = true;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await authenticatedFetch(getApiUrl("/users/me/deletion-request"), {
        method: "POST",
      });
      if (!response.ok) throw new Error("The deletion request failed");
      const result = (await response.json()) as {
        deletionRequestedAt: string | null;
      };
      setProfile((current) =>
        current ? { ...current, deletionRequestedAt: result.deletionRequestedAt } : current,
      );
      setNotice(t("deletionRequested"));
    } catch {
      setError("deletionFailed");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <p className="py-12 text-center text-sm text-muted">{t("loading")}</p>;
  }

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

      <div className="mt-7 flex items-center gap-5">
        <div className="relative size-20 overflow-hidden rounded-full bg-surface">
          {profile?.avatarUrl && (
            <Image
              alt={t("avatar")}
              className="object-cover"
              fill
              sizes="80px"
              src={profile.avatarUrl}
              unoptimized
            />
          )}
        </div>
        <div>
          <label className="block text-sm font-semibold text-ink" htmlFor="avatar">
            {t("avatar")}
          </label>
          <input
            accept="image/jpeg,image/png,image/webp"
            className="mt-2 block max-w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-surface file:px-4 file:py-2 file:font-semibold file:text-ink"
            disabled={uploading}
            id="avatar"
            onChange={(event) => void uploadAvatar(event)}
            type="file"
          />
          <p className="mt-1 text-xs text-muted">{t("avatarHint")}</p>
        </div>
      </div>

      <form className="mt-8 space-y-5" onSubmit={(event) => void saveProfile(event)}>
        <label className="block text-sm font-semibold text-ink" htmlFor="profile-name">
          {t("name")}
          <input
            autoComplete="name"
            className="mt-2 min-h-12 w-full rounded-xl border border-line px-4 font-normal"
            id="profile-name"
            maxLength={100}
            onChange={(event) => {
              profileChanged.current = true;
              setName(event.target.value);
            }}
            required
            value={name}
          />
        </label>

        <label className="block text-sm font-semibold text-ink" htmlFor="profile-email">
          {t("email")}
          <input
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-surface px-4 font-normal text-muted"
            id="profile-email"
            readOnly
            value={profile?.email ?? ""}
          />
        </label>

        <label className="block text-sm font-semibold text-ink" htmlFor="profile-phone">
          {t("phone")}
          <input
            autoComplete="tel"
            className="mt-2 min-h-12 w-full rounded-xl border border-line px-4 font-normal"
            id="profile-phone"
            onChange={(event) => {
              profileChanged.current = true;
              setPhone(event.target.value);
            }}
            type="tel"
            value={phone}
          />
          <span className="mt-1 block text-xs font-normal text-muted">{t("phoneHint")}</span>
        </label>

        <label className="block text-sm font-semibold text-ink" htmlFor="profile-language">
          {t("language")}
          <select
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 font-normal"
            id="profile-language"
            onChange={(event) => {
              profileChanged.current = true;
              const nextLanguage = event.currentTarget.value;
              if (nextLanguage === "en" || nextLanguage === "ur") {
                setLanguage(nextLanguage);
              }
            }}
            value={language}
          >
            <option value="en">{languageText("english")}</option>
            <option value="ur">{languageText("urdu")}</option>
          </select>
        </label>

        <button
          className="min-h-12 rounded-full bg-ink px-6 font-semibold text-white disabled:opacity-60"
          disabled={saving}
          type="submit"
        >
          {saving ? t("saving") : t("save")}
        </button>
      </form>

      <div className="mt-10 border-t border-line pt-6">
        <button
          className="min-h-11 rounded-full border border-red-300 px-5 text-sm font-semibold text-red-800 disabled:opacity-60"
          disabled={deleting || Boolean(profile?.deletionRequestedAt)}
          onClick={() => void requestDeletion()}
          type="button"
        >
          {profile?.deletionRequestedAt
            ? t("deletionAlreadyRequested")
            : deleting
              ? t("saving")
              : t("requestDeletion")}
        </button>
      </div>
    </section>
  );
}
