import { render, screen, waitFor } from "@testing-library/react";
import { Marker } from "maplibre-gl";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../messages/en.json";
import { MapView } from "./MapView";

const mocks = vi.hoisted(() => ({
  clickHandler: null as null | ((event?: { lngLat: { lng: number; lat: number } }) => void),
  handlers: {} as Record<string, Array<(event?: { lngLat: { lng: number; lat: number } }) => void>>,
}));

vi.mock("maplibre-gl", () => ({
  Map: vi.fn(function MockMap() {
    return {
      remove: vi.fn(),
      addControl: vi.fn(),
      isStyleLoaded: vi.fn(() => true),
      getBounds: vi.fn(() => ({
        getSouth: () => 33.5,
        getNorth: () => 34,
        getWest: () => 72.5,
        getEast: () => 73.5,
      })),
      on: vi.fn(
        (event: string, handler: (event?: { lngLat: { lng: number; lat: number } }) => void) => {
          mocks.handlers[event] ??= [];
          mocks.handlers[event].push(handler);
          if (event === "click") {
            mocks.clickHandler = handler;
          }
        },
      ),
    };
  }),
  Marker: vi.fn(function MockMarker() {
    return {
      setLngLat: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
      remove: vi.fn(),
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
    mocks.clickHandler = null;
    mocks.handlers = {};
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

  it("reports selected coordinates for the listing pin picker", async () => {
    process.env.NEXT_PUBLIC_MAP_STYLE_URL =
      "https://api.maptiler.com/maps/streets-v2/style.json?key=test";
    const onLocationChange = vi.fn();

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MapView onLocationChange={onLocationChange} />
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(mocks.clickHandler).toBeTypeOf("function"));
    mocks.clickHandler?.({ lngLat: { lng: 73.0479, lat: 33.6844 } });

    expect(onLocationChange).toHaveBeenCalledWith({
      longitude: 73.0479,
      latitude: 33.6844,
    });
  });

  it("renders result markers and reports bounds after map movement", async () => {
    process.env.NEXT_PUBLIC_MAP_STYLE_URL =
      "https://api.maptiler.com/maps/streets-v2/style.json?key=test";
    const onBoundsChange = vi.fn();
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MapView
          locations={[
            { latitude: 33.7, longitude: 73.1 },
            { latitude: 33.8, longitude: 73.2 },
          ]}
          onBoundsChange={onBoundsChange}
        />
      </NextIntlClientProvider>,
    );

    await waitFor(() => expect(mocks.handlers.load).toHaveLength(2));
    mocks.handlers.load?.forEach((handler) => handler());
    expect(Marker).toHaveBeenCalledTimes(2);

    mocks.handlers.moveend?.[0]?.();
    expect(onBoundsChange).toHaveBeenCalledWith({
      minLatitude: 33.5,
      maxLatitude: 34,
      minLongitude: 72.5,
      maxLongitude: 73.5,
    });
  });
});
