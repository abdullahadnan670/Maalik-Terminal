import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { vi, describe, expect, it } from "vitest";
import messages from "../../messages/en.json";
import { SearchCard } from "./SearchCard";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(""),
}));

describe("SearchCard", () => {
  it("builds a buy search URL", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <SearchCard />
      </NextIntlClientProvider>,
    );

    fireEvent.change(screen.getByPlaceholderText("Sector or society, e.g. F-11, DHA Phase 2"), {
      target: { value: "F-11" },
    });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "house" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(push).toHaveBeenCalledWith("/search?purpose=sale&area=F-11&type=house");
  });

  it("builds a services search URL", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <SearchCard />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Services" }));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(push).toHaveBeenCalledWith("/search?category=shifting");
  });
});
