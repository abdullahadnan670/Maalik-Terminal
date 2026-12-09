import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../messages/en.json";
import { ListingCard } from "./ListingCard";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    <div role="img" aria-label={props.alt || ""} />
  ),
}));

describe("ListingCard", () => {
  const listing = {
    id: "listing-1",
    title: "Modern house",
    pricePkr: 45000000,
    purpose: "sale" as const,
    sector: "F-11",
    areaValue: 10,
    areaUnit: "marla",
    bedrooms: 5,
    bathrooms: 6,
    verified: true,
  };

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3001");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ phone: "+92511234567" }), { status: 200 }),
        ),
    );
  });

  it("shows listing details and save state", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ListingCard listing={listing} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText("Modern house")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save listing" });
    fireEvent.click(save);
    expect(save).toHaveAttribute("aria-pressed", "true");
  });

  it("reveals the call contact through the rate-limited endpoint", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ListingCard listing={listing} />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Call" }));
    expect(await screen.findByRole("link", { name: "+92511234567" })).toHaveAttribute(
      "href",
      "tel:+92511234567",
    );
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/properties/public/listing-1/contact",
      { method: "POST" },
    );
    expect(screen.getByRole("link", { name: "Modern house" })).toHaveAttribute(
      "href",
      "/properties/listing-1",
    );
  });
});
