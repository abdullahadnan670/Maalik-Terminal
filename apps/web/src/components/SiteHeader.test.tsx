import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { SiteHeader } from "./SiteHeader";

const mocks = vi.hoisted(() => ({
  getFirebaseAuth: vi.fn(),
  onAuthStateChanged: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: mocks.onAuthStateChanged,
  signOut: mocks.signOut,
}));

vi.mock("@/lib/firebase", () => ({
  FirebaseConfigurationError: class FirebaseConfigurationError extends Error {},
  getFirebaseAuth: mocks.getFirebaseAuth,
}));

const messages = {
  brand: "Maalik",
  language: { english: "English", urdu: "Urdu" },
  nav: {
    agents: "Agents",
    authStateFailed: "Sign-in status could not be checked",
    buy: "Buy",
    becomeAgent: "Become an agent",
    menu: "Open navigation menu",
    postListing: "Post a listing",
    profile: "My profile",
    rent: "Rent",
    services: "Services",
    signIn: "Sign in",
    signOut: "Sign out",
    signOutFailed: "Could not sign out",
  },
};

describe("SiteHeader authentication action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFirebaseAuth.mockReturnValue({});
    mocks.signOut.mockResolvedValue(undefined);
    mocks.onAuthStateChanged.mockImplementation((_auth, callback) => {
      callback({ uid: "firebase-user-1" });
      return vi.fn();
    });
  });

  it("shows a sign-out action for the current Firebase user", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AuthProvider>
          <SiteHeader />
        </AuthProvider>
      </NextIntlClientProvider>,
    );

    const signOutButtons = await screen.findAllByRole("button", {
      name: "Sign out",
    });
    expect(screen.getByRole("link", { name: "Post a listing" })).toHaveAttribute(
      "href",
      "/properties/new",
    );
    expect(screen.getAllByRole("link", { name: "My profile" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Become an agent" })).toHaveLength(2);
    fireEvent.click(signOutButtons[0]!);

    await waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalledWith({});
    });
  });
});
