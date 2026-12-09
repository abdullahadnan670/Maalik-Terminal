import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentApplicationForm } from "./agent-application-form";

const mocks = vi.hoisted(() => ({
  authenticatedFetch: vi.fn(),
  getFirebaseAuth: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/authenticated-fetch", () => ({
  authenticatedFetch: mocks.authenticatedFetch,
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseAuth: mocks.getFirebaseAuth,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

const messages = {
  agentApplication: {
    agencyName: "Agency name (optional)",
    areasHint: "Separate areas with commas",
    areasServed: "Areas served",
    bio: "Professional introduction (optional)",
    description: "Tell us about your agency",
    loadFailed: "Application could not be loaded",
    loading: "Loading application",
    pending: "Application pending review",
    rejected: "Application rejected",
    submit: "Submit application",
    submitFailed: "Application could not be submitted",
    submitted: "Application submitted",
    submitting: "Submitting",
    title: "Become an agent",
    update: "Update application",
    verified: "Profile verified",
  },
};

const pendingApplication = {
  id: "agent-profile-1",
  agencyName: "North Homes",
  bio: null,
  areasServed: ["F-6", "Bahria Town"],
  verificationStatus: "pending" as const,
  verifiedAt: null,
};

function response(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
  });
}

describe("AgentApplicationForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001");
    mocks.getFirebaseAuth.mockReturnValue({
      authStateReady: vi.fn().mockResolvedValue(undefined),
      currentUser: { uid: "firebase-user-1" },
    });
    mocks.authenticatedFetch.mockResolvedValue(response(null));
  });

  it("submits agent details and displays the pending review state", async () => {
    mocks.authenticatedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(init?.method === "POST" ? response(pendingApplication) : response(null)),
    );

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AgentApplicationForm />
      </NextIntlClientProvider>,
    );

    fireEvent.change(await screen.findByLabelText("Agency name (optional)"), {
      target: { value: "North Homes" },
    });
    fireEvent.change(screen.getByLabelText(/^Areas served/), {
      target: { value: "F-6, Bahria Town" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));

    await screen.findByText("Application pending review");
    expect(mocks.authenticatedFetch).toHaveBeenCalledWith(
      "http://localhost:3001/agents/apply",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          agencyName: "North Homes",
          bio: null,
          areasServed: ["F-6", "Bahria Town"],
        }),
      }),
    );
  });
});
