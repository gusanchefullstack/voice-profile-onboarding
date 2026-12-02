"use client";

import { APIProvider, Map, Marker, useMap } from "@vis.gl/react-google-maps";
import { useEffect } from "react";

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map?.panTo({ lat, lng });
  }, [map, lat, lng]);
  return null;
}

/** Map centered on the address (or current location). Clicking picks a new point. */
export function AddressMap({
  lat,
  lng,
  onPick,
}: {
  lat: number;
  lng: number;
  onPick: (lat: number, lng: number) => void;
}) {
  if (!KEY) return <p className="text-xs text-zinc-500">Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to show the map.</p>;
  return (
    <APIProvider apiKey={KEY}>
      <div className="h-56 overflow-hidden rounded-lg border border-zinc-200">
        <Map
          defaultCenter={{ lat, lng }}
          defaultZoom={16}
          gestureHandling="greedy"
          disableDefaultUI
          onClick={(e) => {
            const p = e.detail.latLng;
            if (p) onPick(p.lat, p.lng);
          }}
        >
          <Marker position={{ lat, lng }} />
          <Recenter lat={lat} lng={lng} />
        </Map>
      </div>
    </APIProvider>
  );
}
