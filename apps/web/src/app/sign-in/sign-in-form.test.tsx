import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignInForm } from "./sign-in-form";

const mocks = vi.hoisted(() => ({
  createUserWithEmailAndPassword: vi.fn(),
  getFirebaseAuth: vi.fn(),
  googleSetCustomParameters: vi.fn(),
  GoogleAuthProvider: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signOut: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: mocks.createUserWithEmailAndPassword,
  GoogleAuthProvider: mocks.GoogleAuthProvider,
  sendPasswordResetEmail: mocks.sendPasswordResetEmail,
  signOut: mocks.signOut,
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
  signInWithPopup: mocks.signInWithPopup,
}));

vi.mock("@/lib/firebase", () => ({
  FirebaseConfigurationError: class FirebaseConfigurationError extends Error {},
  getFirebaseAuth: mocks.getFirebaseAuth,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }),
}));

const messages = {
  auth: {
    authFailed: "Authentication failed",
    continueWithGoogle: "Continue with Google",
    createAccount: "Create account",
    createAccountTitle: "Create your account",
    description: "Sign in to continue",
    email: "Email",
    existingAccount: "Already registered?",
    newAccount: "New here?",
    notConfigured: "Firebase is not configured",
    or: "or",
    password: "Password",
    serviceUnavailable: "Firebase Authentication could not be reached",
    providerDisabled: "This sign-in method is disabled",
    domainNotAuthorized: "This website domain is not authorized",
    invalidApiKey: "The Firebase API key is invalid",
    popupBlocked: "Your browser blocked the Google sign-in popup",
    popupClosed: "The Google sign-in popup was closed before sign-in finished",
    popupCancelled: "Another Google sign-in request is already in progress",
    emailAlreadyInUse: "An account already uses this email",
    accountExistsWithDifferentCredential:
      "An account with this email already exists using a different sign-in method",
    weakPassword: "Choose a stronger password",
    tooManyRequests: "Too many attempts",
    userDisabled: "This account has been disabled",
    forgotPassword: "Forgot password?",
    resetEmailRequired: "Enter your email address first",
    passwordResetSent: "A password reset link has been sent",
    sessionFailed: "Your account could not be connected to the service",
    signIn: "Sign in",
    signInTitle: "Sign in",
    submitting: "Please wait",
    switchToSignIn: "Sign in",
    switchToSignUp: "Create an account",
  },
};

function renderSignInForm() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <SignInForm />
    </NextIntlClientProvider>,
  );
}

describe("SignInForm", () => {
  const firebaseUser = { getIdToken: vi.fn().mockResolvedValue("firebase-id-token") };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001");
    mocks.getFirebaseAuth.mockReturnValue({});
    mocks.GoogleAuthProvider.mockImplementation(() => ({
      setCustomParameters: mocks.googleSetCustomParameters,
    }));
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user: firebaseUser });
    mocks.createUserWithEmailAndPassword.mockResolvedValue({ user: firebaseUser });
    mocks.signInWithPopup.mockResolvedValue({ user: firebaseUser });
    mocks.sendPasswordResetEmail.mockResolvedValue(undefined);
    mocks.signOut.mockResolvedValue(undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("signs in with email and exchanges the ID token with the API", async () => {
    renderSignInForm();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "person@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(mocks.signInWithEmailAndPassword).toHaveBeenCalledWith(
        {},
        "person@example.com",
        "secret123",
      );
      expect(fetch).toHaveBeenCalledWith(
        "http://localhost:3001/auth/session",
        expect.objectContaining({
          method: "POST",
          headers: { Authorization: "Bearer firebase-id-token" },
        }),
      );
      expect(mocks.replace).toHaveBeenCalledWith("/");
    });
  });

  it("supports Google sign-in", async () => {
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => {
      expect(mocks.googleSetCustomParameters).toHaveBeenCalledWith({
        prompt: "select_account",
      });
      expect(mocks.signInWithPopup).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ setCustomParameters: mocks.googleSetCustomParameters }),
      );
      expect(mocks.replace).toHaveBeenCalledWith("/");
    });
  });

  it("explains when an account exists with a different sign-in method", async () => {
    mocks.signInWithPopup.mockRejectedValue({
      code: "auth/account-exists-with-different-credential",
    });
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with this email already exists using a different sign-in method",
    );
  });

  it("treats API network failures as session failures and signs out", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your account could not be connected to the service",
    );
    expect(mocks.signOut).toHaveBeenCalledWith({});
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("explains when Firebase Authentication cannot be reached", async () => {
    mocks.signInWithPopup.mockRejectedValue({
      code: "auth/network-request-failed",
    });
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Firebase Authentication could not be reached",
    );
  });

  it("explains when the browser blocks the Google sign-in popup", async () => {
    mocks.signInWithPopup.mockRejectedValue({
      code: "auth/popup-blocked",
    });
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your browser blocked the Google sign-in popup",
    );
  });

  it("explains when the Firebase API key is invalid", async () => {
    mocks.signInWithPopup.mockRejectedValue({
      code: "auth/invalid-api-key",
    });
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The Firebase API key is invalid");
  });

  it("clears Firebase authentication when API session creation fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your account could not be connected to the service",
    );
    expect(mocks.signOut).toHaveBeenCalledWith({});
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("falls back safely when the return path is malformed", async () => {
    window.history.replaceState(null, "", "/sign-in?returnTo=http%3A%2F%2F%5B");
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/");
    });
  });

  it("sends a password reset email to the entered address", async () => {
    renderSignInForm();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "person@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "A password reset link has been sent",
    );
    expect(mocks.sendPasswordResetEmail).toHaveBeenCalledWith({}, "person@example.com");
  });

  it("creates an account with the Email/Password provider", async () => {
    renderSignInForm();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "new@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(mocks.createUserWithEmailAndPassword).toHaveBeenCalledWith(
        {},
        "new@example.com",
        "secret123",
      );
    });
  });
});
