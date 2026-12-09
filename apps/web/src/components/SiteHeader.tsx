"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useAuth } from "./AuthProvider";
import { LanguageSwitch } from "./LanguageSwitch";

function AccountAction({ className }: { className: string }) {
  const t = useTranslations("nav");
  const { user, error, signOutUser } = useAuth();
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function handleSignOut() {
    setSignOutFailed(false);
    try {
      await signOutUser();
    } catch {
      setSignOutFailed(true);
    }
  }

  if (!user) {
    return (
      <>
        <Link className={className} href="/sign-in">
          {t("signIn")}
        </Link>
        {error && (
          <span className="text-xs text-red-700" role="alert">
            {t("authStateFailed")}
          </span>
        )}
      </>
    );
  }

  return (
    <>
      <Link className={className} href="/profile">
        {t("profile")}
      </Link>
      <Link className={className} href="/become-an-agent">
        {t("becomeAgent")}
      </Link>
      <button className={className} onClick={() => void handleSignOut()} type="button">
        {t("signOut")}
      </button>
      {signOutFailed && (
        <span className="text-xs text-red-700" role="alert">
          {t("signOutFailed")}
        </span>
      )}
    </>
  );
}

export function SiteHeader() {
  const t = useTranslations("nav");
  const brand = useTranslations();
  const [open, setOpen] = useState(false);

  return (
    <header className="border-b border-line px-[clamp(16px,4vw,48px)] py-3.5">
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-[22px] font-bold tracking-tight text-ink">
          {brand("brand")}
        </Link>
        <button
          type="button"
          className="min-h-11 rounded-xl border border-line px-3 text-sm font-semibold text-ink md:hidden"
          aria-expanded={open}
          aria-label={t("menu")}
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true">☰</span>
        </button>
        <nav
          className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 text-sm font-medium md:flex md:w-auto md:flex-row md:gap-5`}
        >
          <a
            className="rounded-lg px-1 py-2.5 text-ink hover:text-brand"
            href="/search?purpose=sale"
          >
            {t("buy")}
          </a>
          <a
            className="rounded-lg px-1 py-2.5 text-ink hover:text-brand"
            href="/search?purpose=rent"
          >
            {t("rent")}
          </a>
          <a className="rounded-lg px-1 py-2.5 text-ink hover:text-brand" href="/services">
            {t("services")}
          </a>
          <a className="rounded-lg px-1 py-2.5 text-ink hover:text-brand" href="/agents">
            {t("agents")}
          </a>
          <Link className="rounded-lg px-1 py-2.5 text-ink hover:text-brand" href="/properties/new">
            {t("postListing")}
          </Link>
          <div className="mt-2 flex items-center gap-2 md:hidden">
            <LanguageSwitch compact />
            <AccountAction className="min-h-11 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white" />
          </div>
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <LanguageSwitch compact />
          <AccountAction className="min-h-11 rounded-full bg-ink px-[22px] py-3 text-sm font-semibold text-white" />
        </div>
      </div>
    </header>
  );
}
