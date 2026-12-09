import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { ListingCreationForm } from "./listing-creation-form";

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

function response(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
  });
}

describe("ListingCreationForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001");
    mocks.getFirebaseAuth.mockReturnValue({
      authStateReady: vi.fn().mockResolvedValue(undefined),
      currentUser: { uid: "firebase-user-1" },
    });
    mocks.authenticatedFetch.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/properties/me?limit=20")) return response({ items: [] });
        if (url.includes("/areas?search=")) {
          return response({
            items: [{ id: "area-1", name: "F-6", city: "Islamabad" }],
          });
        }
        if (url.endsWith("/properties") && init?.method === "POST") {
          return response({ id: "property-1" });
        }
        if (url.endsWith("/submit")) {
          return response({ id: "property-1", status: "pending" });
        }
        return response({ id: "property-1" });
      },
    );
  });

  it("autosaves a multi-step draft, selects an active area, and submits for review", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ListingCreationForm />
      </NextIntlClientProvider>,
    );

    await screen.findByRole("heading", { name: "Post your property" });
    fireEvent.change(screen.getByLabelText("Purpose"), {
      target: { value: "sale" },
    });
    fireEvent.change(screen.getByLabelText("Property type"), {
      target: { value: "house" },
    });
    fireEvent.change(screen.getByLabelText("Listing title"), {
      target: { value: "Family home in F-6" },
    });
    await waitFor(
      () => {
        expect(mocks.authenticatedFetch).toHaveBeenCalledWith(
          "http://localhost:3001/properties",
          expect.objectContaining({ method: "POST" }),
        );
      },
      { timeout: 2_000 },
    );
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "A spacious home close to local amenities." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByLabelText("Price (PKR)");
    expect(mocks.authenticatedFetch).toHaveBeenCalledWith(
      "http://localhost:3001/properties",
      expect.objectContaining({ method: "POST" }),
    );

    fireEvent.change(screen.getByLabelText("Price (PKR)"), {
      target: { value: "25000000" },
    });
    fireEvent.change(screen.getByLabelText("Property size"), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByLabelText("Size unit"), {
      target: { value: "marla" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    const areaInput = await screen.findByRole("combobox", { name: "Area" });
    fireEvent.change(areaInput, { target: { value: "F-6" } });
    fireEvent.click(await screen.findByRole("option", { name: "F-6, Islamabad" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));

    await screen.findByText("Your property has been submitted for review.");
    await waitFor(() => {
      expect(mocks.authenticatedFetch).toHaveBeenCalledWith(
        "http://localhost:3001/properties/property-1/submit",
        expect.objectContaining({ method: "POST" }),
      );
    });
    expect(mocks.authenticatedFetch).toHaveBeenCalledWith(
      "http://localhost:3001/properties/property-1",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("shows a moderation rejection reason when reopening a rejected draft", async () => {
    mocks.authenticatedFetch.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/properties/me?limit=20")) {
        return response({
          items: [{ id: "property-1", status: "rejected" }],
        });
      }
      if (url.endsWith("/properties/property-1")) {
        return response({
          id: "property-1",
          status: "rejected",
          purpose: "sale",
          type: "house",
          title: "Family home",
          description: "A spacious home near local services.",
          pricePkr: 25000000,
          areaValue: "10",
          areaUnit: "marla",
          bedrooms: 4,
          bathrooms: 3,
          furnished: false,
          amenities: [],
          address: null,
          areaId: "area-1",
          area: { name: "F-6", city: "Islamabad" },
          moderationReason: "Please provide proof of ownership.",
          latitude: null,
          longitude: null,
        });
      }
      return response({ items: [] });
    });

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ListingCreationForm />
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText("Please provide proof of ownership.")).toBeInTheDocument();
  });
});
