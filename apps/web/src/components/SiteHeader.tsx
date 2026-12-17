"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useAuth } from "./AuthProvider";
import { LanguageSwitch } from "./LanguageSwitch";

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function DesktopAccountMenu() {
  const t = useTranslations("nav");
  const { user, error, signOutUser } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutside);
      return () => document.removeEventListener("mousedown", handleOutside);
    }
    return undefined;
  }, [menuOpen]);

  async function handleSignOut() {
    setSignOutFailed(false);
    try {
      await signOutUser();
      setMenuOpen(false);
    } catch {
      setSignOutFailed(true);
    }
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          className="inline-flex min-h-10 items-center whitespace-nowrap rounded-full bg-ink px-5 text-sm font-semibold text-white transition hover:bg-brand"
          href="/sign-in"
        >
          {t("signIn")}
        </Link>
        {Boolean(error) && (
          <span className="text-xs text-red-700" role="alert">
            {t("authStateFailed")}
          </span>
        )}
      </div>
    );
  }

  const displayName = user.displayName || user.email?.split("@")[0] || t("profile");
  const initials = getInitials(user.displayName, user.email);

  return (
    <div className="relative" ref={menuRef}>
      <button
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label={t("accountMenu")}
        className="flex min-h-10 items-center gap-2.5 rounded-full border border-line bg-white py-1 pe-3 ps-1.5 text-sm font-semibold text-ink shadow-xs transition hover:border-brand"
        onClick={() => setMenuOpen((prev) => !prev)}
        type="button"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
          {initials}
        </span>
        <span className="max-w-[120px] truncate whitespace-nowrap">{displayName}</span>
        <span aria-hidden="true" className="text-xs text-muted">
          ▾
        </span>
      </button>

      {menuOpen && (
        <div
          className="absolute end-0 top-full z-40 mt-2 w-60 rounded-2xl border border-line bg-white p-2 shadow-xl"
          role="menu"
        >
          <div className="border-b border-line px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
            {user.email && <p className="truncate text-xs text-muted">{user.email}</p>}
          </div>

          <div className="flex flex-col py-1 text-sm">
            {[
              ["/profile", t("profile")],
              ["/inbox", t("inbox")],
              ["/favorites", t("favorites")],
              ["/saved-searches", t("savedSearches")],
              ["/notifications", t("notifications")],
              ["/verification", t("verification")],
            ].map(([href, label]) => (
              <Link
                className="rounded-xl px-3 py-2 font-medium text-ink transition hover:bg-surface hover:text-brand"
                href={href!}
                key={href}
                onClick={() => setMenuOpen(false)}
                role="menuitem"
              >
                {label}
              </Link>
            ))}
          </div>

          <div className="flex flex-col border-t border-line py-1 text-sm">
            {[
              ["/become-an-agent", t("becomeAgent")],
              ["/providers/dashboard", t("providerDashboard")],
              ["/admin", t("admin")],
            ].map(([href, label]) => (
              <Link
                className="rounded-xl px-3 py-2 font-medium text-ink transition hover:bg-surface hover:text-brand"
                href={href!}
                key={href}
                onClick={() => setMenuOpen(false)}
                role="menuitem"
              >
                {label}
              </Link>
            ))}
          </div>

          <div className="border-t border-line pt-1">
            <button
              className="flex w-full items-center rounded-xl px-3 py-2 text-start text-sm font-semibold text-red-700 transition hover:bg-red-50"
              onClick={() => void handleSignOut()}
              role="menuitem"
              type="button"
            >
              {t("signOut")}
            </button>
            {signOutFailed && (
              <p className="px-3 py-1 text-xs text-red-700" role="alert">
                {t("signOutFailed")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const t = useTranslations("nav");
  const brand = useTranslations();
  const { user, signOutUser } = useAuth();
  const [open, setOpen] = useState(false);

  const closeSidebar = () => setOpen(false);

  async function handleMobileSignOut() {
    try {
      await signOutUser();
      closeSidebar();
    } catch {
      // Handled gracefully
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 px-[clamp(16px,4vw,48px)] py-3 backdrop-blur">
      <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-4">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[20px] font-bold tracking-tight text-ink"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white">
            M
          </span>
          <span>{brand("brand")}</span>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 text-sm font-medium md:flex">
          <a
            className="whitespace-nowrap rounded-lg px-3 py-2 text-ink transition hover:bg-surface hover:text-brand"
            href="/search?purpose=sale"
          >
            {t("buy")}
          </a>
          <a
            className="whitespace-nowrap rounded-lg px-3 py-2 text-ink transition hover:bg-surface hover:text-brand"
            href="/search?purpose=rent"
          >
            {t("rent")}
          </a>
          <Link
            className="whitespace-nowrap rounded-lg px-3 py-2 text-ink transition hover:bg-surface hover:text-brand"
            href="/services"
          >
            {t("services")}
          </Link>
          <Link
            className="whitespace-nowrap rounded-lg px-3 py-2 text-ink transition hover:bg-surface hover:text-brand"
            href="/insights"
          >
            {t("insights")}
          </Link>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            className="inline-flex min-h-10 items-center whitespace-nowrap rounded-full bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-dark"
            href="/properties/new"
          >
            {t("postListing")}
          </Link>
          <LanguageSwitch compact />
          <DesktopAccountMenu />
        </div>

        {/* Mobile hamburger button */}
        <button
          type="button"
          className="min-h-10 rounded-xl border border-line px-3 text-sm font-semibold text-ink md:hidden"
          aria-expanded={open}
          aria-label={t("menu")}
          onClick={() => setOpen(true)}
        >
          <span aria-hidden="true">☰</span>
        </button>
      </div>

      {/* Mobile slide-over sidebar drawer */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={closeSidebar}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 end-0 z-50 flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <Link
                href="/"
                className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink"
                onClick={closeSidebar}
              >
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand text-xs font-extrabold text-white">
                  M
                </span>
                {brand("brand")}
              </Link>
              <button
                type="button"
                className="flex size-10 items-center justify-center rounded-xl border border-line text-lg font-semibold text-ink"
                aria-label={t("menu")}
                onClick={closeSidebar}
              >
                ✕
              </button>
            </div>

            {user && (
              <div className="flex items-center gap-3 rounded-2xl bg-surface p-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  {getInitials(user.displayName, user.email)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {user.displayName || user.email?.split("@")[0]}
                  </p>
                  {user.email && <p className="truncate text-xs text-muted">{user.email}</p>}
                </div>
              </div>
            )}

            <nav className="flex flex-col gap-1 text-sm font-medium">
              <a
                className="rounded-xl px-3 py-2.5 text-ink hover:bg-surface hover:text-brand"
                href="/search?purpose=sale"
                onClick={closeSidebar}
              >
                {t("buy")}
              </a>
              <a
                className="rounded-xl px-3 py-2.5 text-ink hover:bg-surface hover:text-brand"
                href="/search?purpose=rent"
                onClick={closeSidebar}
              >
                {t("rent")}
              </a>
              <Link
                className="rounded-xl px-3 py-2.5 text-ink hover:bg-surface hover:text-brand"
                href="/services"
                onClick={closeSidebar}
              >
                {t("services")}
              </Link>
              <Link
                className="rounded-xl px-3 py-2.5 text-ink hover:bg-surface hover:text-brand"
                href="/insights"
                onClick={closeSidebar}
              >
                {t("insights")}
              </Link>
              <Link
                className="mt-1 rounded-xl bg-brand px-3 py-2.5 text-center font-semibold text-white"
                href="/properties/new"
                onClick={closeSidebar}
              >
                {t("postListing")}
              </Link>
            </nav>

            {user && (
              <div className="flex flex-col gap-1 border-t border-line pt-3 text-sm font-medium">
                {[
                  ["/profile", t("profile")],
                  ["/inbox", t("inbox")],
                  ["/favorites", t("favorites")],
                  ["/saved-searches", t("savedSearches")],
                  ["/notifications", t("notifications")],
                  ["/verification", t("verification")],
                  ["/become-an-agent", t("becomeAgent")],
                  ["/providers/dashboard", t("providerDashboard")],
                  ["/admin", t("admin")],
                ].map(([href, label]) => (
                  <Link
                    className="rounded-xl px-3 py-2 text-ink hover:bg-surface hover:text-brand"
                    href={href!}
                    key={href}
                    onClick={closeSidebar}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            )}

            <div className="mt-auto flex flex-col gap-2 border-t border-line pt-4">
              <LanguageSwitch compact />
              {user ? (
                <button
                  className="flex min-h-11 w-full items-center justify-center rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
                  onClick={() => void handleMobileSignOut()}
                  type="button"
                >
                  {t("signOut")}
                </button>
              ) : (
                <Link
                  className="flex min-h-11 w-full items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-white"
                  href="/sign-in"
                  onClick={closeSidebar}
                >
                  {t("signIn")}
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </header>
  );
}
