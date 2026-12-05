import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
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
    phone: "+92511234567",
  };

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

  it("reveals the call contact", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ListingCard listing={listing} />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Call" }));
    expect(screen.getByRole("link", { name: "+92511234567" })).toHaveAttribute(
      "href",
      "tel:+92511234567",
    );
  });
});
