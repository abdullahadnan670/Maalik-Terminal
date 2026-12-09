import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LanguageSwitch } from "./LanguageSwitch";

describe("LanguageSwitch", () => {
  it("offers a switch back to English from Urdu in compact mode", () => {
    const onLocaleChange = vi.fn();

    render(
      <NextIntlClientProvider
        locale="ur"
        messages={{ language: { english: "English", urdu: "اردو" } }}
      >
        <LanguageSwitch compact onLocaleChange={onLocaleChange} />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "English" }));

    expect(onLocaleChange).toHaveBeenCalledWith("en");
  });
});
