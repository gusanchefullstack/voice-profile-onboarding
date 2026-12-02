"use client";

import { useRef, useState } from "react";
import { AddressMap } from "@/components/address-map";
import { geocodeAddress, type AddressKind } from "@/components/profile-draft";

/** Address as text, current location, or a point picked on the map. */
export function AddressField({
  kind,
  label,
  address,
  lat,
  lng,
  required,
  highlight,
  onChange,
}: {
  kind: AddressKind;
  label: string;
  address: string;
  lat: number | null;
  lng: number | null;
  required?: boolean;
  highlight?: boolean;
  onChange: (address: string, lat: number | null, lng: number | null, how: "typed" | "geocoded" | "map" | "gps") => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Each user action bumps this. An async result (GPS, lookup) is applied only if no newer action
  // happened meanwhile, so a late location can't overwrite an address typed while waiting.
  const seq = useRef(0);

  async function resolveText() {
    if (address.trim().length < 3) return;
    const mine = ++seq.current;
    setBusy(true);
    const r = await geocodeAddress({ address });
    setBusy(false);
    if (mine !== seq.current) return;
    if (r) {
      onChange(r.formattedAddress, r.lat, r.lng, "geocoded");
      setMsg(null);
    } else setMsg("We couldn't find that address. Check it, or pick it on the map.");
  }

  async function reverse(la: number, ln: number, how: "map" | "gps", mine = ++seq.current) {
    setBusy(true);
    const r = await geocodeAddress({ lat: la, lng: ln });
    setBusy(false);
    if (mine !== seq.current) return;
    onChange(r?.formattedAddress ?? `${la.toFixed(5)}, ${ln.toFixed(5)}`, la, ln, how);
  }

  function useMyLocation() {
    if (!navigator.geolocation) return setMsg("Location isn't available in this browser.");
    const mine = ++seq.current;
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (mine !== seq.current) return setBusy(false); // the user typed or picked something else meanwhile
        void reverse(pos.coords.latitude, pos.coords.longitude, "gps", mine);
      },
      () => {
        setBusy(false);
        if (mine !== seq.current) return;
        setMsg("Location permission was denied. Type the address instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className={`space-y-2 rounded-lg p-2 ${highlight ? "bg-amber-50 ring-1 ring-amber-300" : ""}`}>
      <label className="label" htmlFor={`${kind}-address`}>
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={`${kind}-address`}
          className="input"
          value={address}
          required={required}
          placeholder="Street, city, ZIP"
          onChange={(e) => {
            seq.current++;
            onChange(e.target.value, null, null, "typed");
          }}
          onBlur={resolveText}
        />
        <button type="button" className="btn-secondary shrink-0" onClick={useMyLocation} disabled={busy}>
          📍 Here
        </button>
      </div>
      {msg && <p className="error">{msg}</p>}
      {lat != null && lng != null && <AddressMap lat={lat} lng={lng} onPick={(la, ln) => void reverse(la, ln, "map")} />}
    </div>
  );
}
