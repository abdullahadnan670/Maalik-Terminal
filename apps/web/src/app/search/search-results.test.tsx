import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { SearchResults } from "./search-results";

const navigation = vi.hoisted(() => ({
  queryString: "",
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: navigation.push,
    replace: navigation.replace,
    refresh: navigation.refresh,
  }),
  useSearchParams: () => new URLSearchParams(navigation.queryString),
}));

vi.mock("@/components/ListingCard", async () => {
  const React = await import("react");
  return {
    ListingCard: ({ listing }: { listing: { title: string } }) =>
      React.createElement("article", null, listing.title),
  };
});

vi.mock("@/components/MapView", async () => {
  const React = await import("react");
  return {
    MapView: ({ locations = [] }: { locations?: Array<{ latitude: number; longitude: number }> }) =>
      React.createElement("div", { "data-testid": "search-map" }, String(locations.length)),
  };
});

describe("SearchResults", () => {
  beforeEach(() => {
    navigation.queryString = "";
    navigation.push.mockReset();
    navigation.replace.mockReset();
    navigation.refresh.mockReset();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "property-1",
                title: "Modern family home",
                pricePkr: 25000000,
                purpose: "sale",
                areaValue: "10",
                areaUnit: "marla",
                bedrooms: 4,
                bathrooms: 3,
                furnished: true,
                amenities: ["parking"],
                verifiedAt: null,
                area: { name: "F-6", city: "Islamabad" },
                latitude: 33.7,
                longitude: 73.1,
                coverUrl: null,
              },
            ],
            nextCursor: null,
          }),
          { status: 200 },
        ),
      ),
    );
  });

  function renderResults() {
    return render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <SearchResults />
      </NextIntlClientProvider>,
    );
  }

  it("loads URL filters and shows result cards and their map markers", async () => {
    navigation.queryString = "purpose=sale&area=F-6&type=house";
    renderResults();

    expect(await screen.findByText("Modern family home")).toBeInTheDocument();
    expect(screen.getByTestId("search-map")).toHaveTextContent("1");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/properties/public/search?purpose=sale&type=house&area=F-6",
      { signal: expect.any(AbortSignal) },
    );
  });

  it("applies filter changes back to the URL", async () => {
    navigation.queryString = "purpose=sale&area=F-6";
    renderResults();

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.change(screen.getByLabelText("Minimum bedrooms"), {
      target: { value: "4" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(navigation.push).toHaveBeenCalledWith("/search?purpose=sale&area=F-6&minBedrooms=4", {
      scroll: false,
    });
  });

  it("shows a clear empty state when no properties match", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ items: [], nextCursor: null }), {
          status: 200,
        }),
      ),
    );
    renderResults();

    expect(
      await screen.findByRole("heading", { name: "No properties match these filters" }),
    ).toBeInTheDocument();
  });
});
