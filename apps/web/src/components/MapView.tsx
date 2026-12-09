"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { AttributionControl, Map, Marker, NavigationControl } from "maplibre-gl";

export type MapLocation = {
  latitude: number;
  longitude: number;
};

type MapViewProps = {
  className?: string;
  onLocationChange?: (location: MapLocation) => void;
  selectedLocation?: MapLocation | null;
  longitude?: number;
  latitude?: number;
  zoom?: number;
};

export function MapView({
  className = "",
  onLocationChange,
  selectedLocation = null,
  longitude = 73.0479,
  latitude = 33.6844,
  zoom = 11,
}: MapViewProps) {
  const t = useTranslations("base");
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  const styleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL;
  const missingStyle = !styleUrl || styleUrl.includes("YOUR_MAPTILER_KEY");

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  useEffect(() => {
    if (missingStyle || !styleUrl) return;

    if (!containerRef.current) return;

    const map = new Map({
      container: containerRef.current,
      style: styleUrl,
      center: [longitude, latitude],
      zoom,
      attributionControl: false,
    });
    mapRef.current = map;

    map.addControl(new NavigationControl({ showCompass: true }), "top-right");
    map.addControl(
      new AttributionControl({
        customAttribution: "© MapTiler © OpenStreetMap contributors",
        compact: true,
      }),
      "bottom-right",
    );
    map.on("click", (event) => {
      const location = {
        longitude: event.lngLat.lng,
        latitude: event.lngLat.lat,
      };
      markerRef.current ??= new Marker();
      markerRef.current.setLngLat([location.longitude, location.latitude]).addTo(map);
      onLocationChangeRef.current?.(location);
    });

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [latitude, longitude, missingStyle, styleUrl, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedLocation) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    markerRef.current ??= new Marker();
    markerRef.current.setLngLat([selectedLocation.longitude, selectedLocation.latitude]).addTo(map);
  }, [selectedLocation]);

  return (
    <div
      role="region"
      aria-label={t("mapLabel")}
      className={`relative min-h-[320px] overflow-hidden rounded-[20px] border border-line bg-surface ${className}`}
    >
      <div ref={containerRef} className="absolute inset-0" />
      {missingStyle && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">
          {t("mapUnavailable")}
        </div>
      )}
    </div>
  );
}
