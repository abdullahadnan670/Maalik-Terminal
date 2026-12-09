"use client";

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { FirebaseConfigurationError, getFirebaseAuth } from "@/lib/firebase";

type AuthMode = "signIn" | "signUp";
type AuthErrorMessageKey =
  | "authFailed"
  | "notConfigured"
  | "serviceUnavailable"
  | "providerDisabled"
  | "domainNotAuthorized"
  | "invalidApiKey"
  | "popupBlocked"
  | "popupClosed"
  | "popupCancelled"
  | "emailAlreadyInUse"
  | "accountExistsWithDifferentCredential"
  | "weakPassword"
  | "tooManyRequests"
  | "userDisabled"
  | "sessionFailed";

function getAuthErrorMessage(
  error: unknown,
  translate: (key: AuthErrorMessageKey) => string,
): string {
  if (error instanceof FirebaseConfigurationError) {
    return translate("notConfigured");
  }

  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;

  switch (code) {
    case "auth/network-request-failed":
      return translate("serviceUnavailable");
    case "auth/operation-not-allowed":
      return translate("providerDisabled");
    case "auth/unauthorized-domain":
      return translate("domainNotAuthorized");
    case "auth/invalid-api-key":
      return translate("invalidApiKey");
    case "auth/popup-blocked":
      return translate("popupBlocked");
    case "auth/popup-closed-by-user":
      return translate("popupClosed");
    case "auth/cancelled-popup-request":
      return translate("popupCancelled");
    case "auth/email-already-in-use":
      return translate("emailAlreadyInUse");
    case "auth/account-exists-with-different-credential":
      return translate("accountExistsWithDifferentCredential");
    case "auth/weak-password":
      return translate("weakPassword");
    case "auth/too-many-requests":
      return translate("tooManyRequests");
    case "auth/user-disabled":
      return translate("userDisabled");
    case "api/session-failed":
      return translate("sessionFailed");
    default:
      return translate("authFailed");
  }
}

function getSafeReturnPath(): string {
  const returnTo = new URLSearchParams(window.location.search).get("returnTo");
  if (!returnTo) return "/";

  try {
    const target = new URL(returnTo, window.location.origin);
    return target.origin === window.location.origin
      ? `${target.pathname}${target.search}${target.hash}`
      : "/";
  } catch {
    return "/";
  }
}

export function SignInForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signIn");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  async function createApiSession(idToken: string) {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (!apiUrl) {
      throw Object.assign(new Error("The API URL is not configured"), {
        code: "api/session-failed",
      });
    }

    let response: Response;
    try {
      response = await fetch(`${apiUrl.replace(/\/$/, "")}/auth/session`, {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
    } catch {
      throw Object.assign(new Error("Could not reach the API session endpoint"), {
        code: "api/session-failed",
      });
    }

    if (!response.ok) {
      throw Object.assign(new Error("The API rejected the Firebase session"), {
        code: "api/session-failed",
      });
    }
  }

  async function finishSignIn(user: { getIdToken: () => Promise<string> }) {
    try {
      await createApiSession(await user.getIdToken());
    } catch (sessionError) {
      try {
        await signOut(getFirebaseAuth());
      } catch {
        // Keep the original session error if cleanup sign-out fails.
      }
      throw sessionError;
    }
    router.replace(getSafeReturnPath());
    router.refresh();
  }

  async function resetPassword() {
    const email = emailInput.current?.value.trim();
    if (!email) {
      setError(t("resetEmailRequired"));
      setNotice(null);
      return;
    }

    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), email);
      setNotice(t("passwordResetSent"));
    } catch (caughtError) {
      setError(getAuthErrorMessage(caughtError, t));
    } finally {
      setPending(false);
    }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");

    try {
      const auth = getFirebaseAuth();
      const credential =
        mode === "signUp"
          ? await createUserWithEmailAndPassword(auth, email, password)
          : await signInWithEmailAndPassword(auth, email, password);
      await finishSignIn(credential.user);
    } catch (caughtError) {
      setError(getAuthErrorMessage(caughtError, t));
    } finally {
      setPending(false);
    }
  }

  async function signInWithGoogle() {
    setPending(true);
    setError(null);
    setNotice(null);

    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(auth, provider);
      await finishSignIn(credential.user);
    } catch (caughtError) {
      if (process.env.NODE_ENV !== "production") {
        const code =
          typeof caughtError === "object" && caughtError !== null && "code" in caughtError
            ? String((caughtError as { code: unknown }).code)
            : "unknown";
        console.error(`[auth] Google sign-in failed (${code})`);
      }
      setError(getAuthErrorMessage(caughtError, t));
    } finally {
      setPending(false);
    }
  }

  const isSigningUp = mode === "signUp";

  return (
    <section className="mx-auto w-full max-w-[440px] rounded-[24px] border border-line bg-white p-6 shadow-sm sm:p-8">
      <h1 className="m-0 text-2xl font-bold text-ink">
        {t(isSigningUp ? "createAccountTitle" : "signInTitle")}
      </h1>
      <p className="mt-2 text-sm text-muted">{t("description")}</p>

      <form className="mt-6 flex flex-col gap-4" onSubmit={submitEmail}>
        <label className="flex flex-col gap-2 text-sm font-semibold text-ink">
          {t("email")}
          <input
            required
            autoComplete="email"
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
            name="email"
            ref={emailInput}
            type="email"
          />
        </label>
        {!isSigningUp && (
          <button
            className="self-start text-sm font-semibold text-brand underline"
            disabled={pending}
            onClick={() => void resetPassword()}
            type="button"
          >
            {t("forgotPassword")}
          </button>
        )}
        <label className="flex flex-col gap-2 text-sm font-semibold text-ink">
          {t("password")}
          <input
            required
            minLength={6}
            autoComplete={isSigningUp ? "new-password" : "current-password"}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
            name="password"
            type="password"
          />
        </label>
        {error && (
          <p className="m-0 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="m-0 text-sm text-green-700" role="status">
            {notice}
          </p>
        )}
        <button
          className="min-h-12 rounded-full bg-brand px-5 font-semibold text-white disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {t(pending ? "submitting" : isSigningUp ? "createAccount" : "signIn")}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        {t("or")}
        <span className="h-px flex-1 bg-line" />
      </div>

      <button
        className="min-h-12 w-full rounded-full border border-line px-5 font-semibold text-ink disabled:opacity-60"
        disabled={pending}
        onClick={signInWithGoogle}
        type="button"
      >
        {t("continueWithGoogle")}
      </button>

      <p className="mb-0 mt-6 text-center text-sm text-muted">
        {t(isSigningUp ? "existingAccount" : "newAccount")}{" "}
        <button
          className="font-semibold text-brand underline"
          disabled={pending}
          onClick={() => {
            setError(null);
            setMode(isSigningUp ? "signIn" : "signUp");
          }}
          type="button"
        >
          {t(isSigningUp ? "switchToSignIn" : "switchToSignUp")}
        </button>
      </p>
    </section>
  );
}
