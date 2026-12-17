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
  brand: "Maalik Terminal",
  language: { english: "English", urdu: "Urdu" },
  nav: {
    accountMenu: "Account menu",
    admin: "Admin",
    agents: "Agents",
    authStateFailed: "Sign-in status could not be checked",
    becomeAgent: "Become an agent",
    buy: "Buy",
    favorites: "Favorites",
    inbox: "Inbox",
    insights: "Price insights",
    menu: "Open navigation menu",
    notifications: "Notifications",
    postListing: "Post a listing",
    profile: "My profile",
    providerDashboard: "Provider dashboard",
    rent: "Rent",
    savedSearches: "Saved searches",
    services: "Services",
    signIn: "Sign in",
    signOut: "Sign out",
    signOutFailed: "Could not sign out",
    verification: "Verification",
  },
};

describe("SiteHeader authentication action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFirebaseAuth.mockReturnValue({});
    mocks.signOut.mockResolvedValue(undefined);
    mocks.onAuthStateChanged.mockImplementation((_auth, callback) => {
      callback({ uid: "firebase-user-1", displayName: "Abdullah Adnan", email: "a@example.com" });
      return vi.fn();
    });
  });

  it("opens the account dropdown menu and supports sign-out and mobile sidebar", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AuthProvider>
          <SiteHeader />
        </AuthProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("link", { name: "Post a listing" })).toHaveAttribute(
      "href",
      "/properties/new",
    );

    // Open desktop account dropdown
    const accountBtn = await screen.findByRole("button", { name: "Account menu" });
    fireEvent.click(accountBtn);

    expect(screen.getByRole("menuitem", { name: "My profile" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Inbox" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Become an agent" })).toBeInTheDocument();

    // Open mobile sidebar drawer
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Sign out from dropdown
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalledWith({});
    });
  });
});
