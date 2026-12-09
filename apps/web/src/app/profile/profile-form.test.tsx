import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileForm } from "./profile-form";

const mocks = vi.hoisted(() => ({
  authenticatedFetch: vi.fn(),
  getFirebaseAuth: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/authenticated-fetch", () => ({
  authenticatedFetch: mocks.authenticatedFetch,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }),
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseAuth: mocks.getFirebaseAuth,
}));

const messages = {
  language: { english: "English", urdu: "Urdu" },
  profile: {
    avatar: "Profile photo",
    avatarHint: "JPEG, PNG, or WebP; maximum 10 MB.",
    avatarFailed: "Photo upload failed",
    avatarSaved: "Profile photo updated.",
    confirmDeletion: "Confirm account deletion request?",
    deletionAlreadyRequested: "Deletion request pending",
    deletionFailed: "Deletion request failed",
    deletionRequested: "Deletion request submitted",
    description: "Manage your details",
    email: "Email",
    english: "English",
    language: "Preferred language",
    loadFailed: "Profile could not be loaded",
    loading: "Loading your profile...",
    name: "Name",
    phone: "Contact phone",
    phoneHint: "Optional and unverified",
    requestDeletion: "Request account deletion",
    save: "Save profile",
    saveFailed: "Profile could not be saved",
    saved: "Profile saved.",
    saving: "Saving...",
    title: "Your profile",
    uploading: "Uploading...",
    urdu: "Urdu",
  },
};

const existingProfile = {
  id: "database-user-1",
  email: "person@example.com",
  name: "Test Person",
  phone: null,
  avatarUrl: null,
  language: "en" as const,
  deletionRequestedAt: null,
};

function response(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
  });
}

function renderProfileForm() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProfileForm />
    </NextIntlClientProvider>,
  );
}

describe("ProfileForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001");
    mocks.getFirebaseAuth.mockReturnValue({
      authStateReady: vi.fn().mockResolvedValue(undefined),
      currentUser: { uid: "firebase-user-1" },
    });
    mocks.authenticatedFetch.mockResolvedValue(response(existingProfile));
  });

  it("loads and saves only the current user's profile fields", async () => {
    const updatedProfile = {
      ...existingProfile,
      name: "Updated Person",
      language: "ur" as const,
    };
    mocks.authenticatedFetch
      .mockResolvedValueOnce(response(existingProfile))
      .mockResolvedValueOnce(response(updatedProfile));

    renderProfileForm();

    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Updated Person" } });
    fireEvent.change(screen.getByLabelText("Preferred language"), {
      target: { value: "ur" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await screen.findByRole("status");
    expect(mocks.authenticatedFetch).toHaveBeenCalledWith(
      "http://localhost:3001/users/me",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          name: "Updated Person",
          phone: null,
          language: "ur",
        }),
      }),
    );
    expect(document.cookie).toContain("locale=ur");
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
  });

  it("redirects unauthenticated visitors to sign-in", async () => {
    mocks.getFirebaseAuth.mockReturnValue({
      authStateReady: vi.fn().mockResolvedValue(undefined),
      currentUser: null,
    });

    renderProfileForm();

    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/sign-in?returnTo=%2Fprofile");
    });
    expect(mocks.authenticatedFetch).not.toHaveBeenCalled();
  });
});
