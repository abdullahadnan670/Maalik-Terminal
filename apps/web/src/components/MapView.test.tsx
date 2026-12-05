import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../messages/en.json";
import { MapView } from "./MapView";

vi.mock("maplibre-gl", () => ({
  Map: vi.fn(function MockMap() {
    return {
      remove: vi.fn(),
      addControl: vi.fn(),
    };
  }),
  NavigationControl: vi.fn(function MockNavigationControl() {
    return {};
  }),
  AttributionControl: vi.fn(function MockAttributionControl() {
    return {};
  }),
}));

describe("MapView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders an interactive map region", () => {
    process.env.NEXT_PUBLIC_MAP_STYLE_URL =
      "https://api.maptiler.com/maps/streets-v2/style.json?key=test";

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MapView />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("region", { name: "Interactive map" })).toBeInTheDocument();
  });

  it("shows a configuration fallback when the MapTiler style is missing", () => {
    delete process.env.NEXT_PUBLIC_MAP_STYLE_URL;

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MapView />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByText("Map is unavailable. Configure NEXT_PUBLIC_MAP_STYLE_URL."),
    ).toBeInTheDocument();
  });
});
