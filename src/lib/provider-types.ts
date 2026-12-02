import type { Category } from "@/lib/profile-schema";

/** Utilities, always suggested from the home address. */
export const UTILITY_TYPES = ["water", "energy", "natural_gas", "internet", "mobile"] as const;
/** Health coverage and care, always suggested from the home address. */
export const HEALTH_TYPES = ["care_network", "health_insurer", "public_program", "public_health"] as const;
export const SERVICE_TYPES = [...UTILITY_TYPES, ...HEALTH_TYPES] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_LABEL: Record<ServiceType, string> = {
  water: "Water",
  energy: "Energy",
  natural_gas: "Natural gas",
  internet: "Internet",
  mobile: "Mobile",
  care_network: "Care network",
  health_insurer: "Health insurer",
  public_program: "Public program",
  public_health: "Public health",
};

export type Suggestion = {
  candidateId: string;
  name: string;
  category: Category;
  /** Set for household services that are always suggested (utilities and health options). */
  serviceType: ServiceType | null;
  phone: string | null;
  address: string | null;
  website: string | null;
  lat: number | null;
  lng: number | null;
  googlePlaceId: string | null;
  source: "google_places" | "llm_inferred";
  verified: boolean;
  anchor: "home" | "work" | "none";
  distanceMeters: number | null;
  reason: string;
};

/**
 * Display and importance order: landlord, utilities, healthcare, supermarkets, restaurants,
 * entertainment, then the rest. Fractions order items inside a group.
 */
export function priorityOf(s: Pick<Suggestion, "category" | "serviceType">): number {
  const t = s.serviceType;
  if (s.category === "landlord") return 0;
  if (t && (UTILITY_TYPES as readonly string[]).includes(t)) return 1 + UTILITY_TYPES.indexOf(t as never) / 10;
  if (s.category === "utilities" || s.category === "telecom") return 1.9;
  if (t && (HEALTH_TYPES as readonly string[]).includes(t)) return 2 + HEALTH_TYPES.indexOf(t as never) / 10;
  if (s.category === "healthcare") return 2.9; // nearby clinics, after the health options
  if (s.category === "supermarkets" || s.category === "groceries") return 3;
  if (s.category === "restaurants") return 4;
  if (s.category === "entertainment") return 5;
  return 6;
}
