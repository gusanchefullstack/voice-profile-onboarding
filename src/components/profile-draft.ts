"use client";

import { useCallback, useState } from "react";

export type Draft = {
  firstName: string;
  lastName: string;
  phone: string;
  birthday: string;
  homeAddress: string;
  homeLat: number | null;
  homeLng: number | null;
  workAddress: string;
  workLat: number | null;
  workLng: number | null;
};

export const EMPTY_DRAFT: Draft = {
  firstName: "",
  lastName: "",
  phone: "",
  birthday: "",
  homeAddress: "",
  homeLat: null,
  homeLng: null,
  workAddress: "",
  workLat: null,
  workLng: null,
};

export type AddressKind = "home" | "work";

export function useDraft() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const update = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);
  return { draft, update };
}

export function setAddressPatch(kind: AddressKind, address: string, lat: number | null, lng: number | null): Partial<Draft> {
  return kind === "home"
    ? { homeAddress: address, homeLat: lat, homeLng: lng }
    : { workAddress: address, workLat: lat, workLng: lng };
}

export async function geocodeAddress(body: { address: string } | { lat: number; lng: number }) {
  const res = await fetch("/api/geocode", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return (await res.json()) as { formattedAddress: string; lat: number; lng: number };
}

export async function saveProfile(
  variant: "form" | "voice",
  draft: Draft,
  transcript: string,
  startedAt: Date,
  voiceConversationId: string | null = null,
) {
  const res = await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      variant,
      ...draft,
      workAddress: draft.workAddress.trim() || null,
      transcript,
      startedAt: startedAt.toISOString(),
      voiceConversationId,
    }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string; issues?: { path: string[]; message: string }[] };
    const detail = data.issues?.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(detail || data.error || "Could not save profile");
  }
}
