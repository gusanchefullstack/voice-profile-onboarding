const KEY = () => {
  const k = process.env.GOOGLE_MAPS_API_KEY;
  if (!k) throw new Error("GOOGLE_MAPS_API_KEY is not set");
  return k;
};

export type GeoResult = { formattedAddress: string; lat: number; lng: number };

/** Forward (address) or reverse (lat/lng) geocoding with the Geocoding API. */
export async function geocode(input: { address: string } | { lat: number; lng: number }): Promise<GeoResult | null> {
  const params = new URLSearchParams({ key: KEY() });
  if ("address" in input) params.set("address", input.address);
  else params.set("latlng", `${input.lat},${input.lng}`);
  const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params}`);
  const data = (await res.json()) as {
    status: string;
    results: { formatted_address: string; geometry: { location: { lat: number; lng: number } } }[];
  };
  const first = data.results?.[0];
  if (data.status !== "OK" || !first) return null;
  return { formattedAddress: first.formatted_address, ...first.geometry.location };
}

export type Place = {
  placeId: string;
  name: string;
  address: string | null;
  phone: string | null;
  website: string | null;
  lat: number;
  lng: number;
  types: string[];
  rating: number | null;
};

/** Places are suggested only within this distance of home or work: 5 miles. */
export const SEARCH_RADIUS_METERS = 8047;

const NON_BUSINESS_TYPES = new Set([
  "park",
  "national_park",
  "state_park",
  "dog_park",
  "playground",
  "natural_feature",
  "locality",
  "neighborhood",
  "sublocality",
  "political",
  "route",
]);

/** Text search (Places API (New)) biased to the search radius, then hard-filtered by distance. */
export async function searchPlaces(query: string, center: { lat: number; lng: number }, max = 5): Promise<(Place & { distanceMeters: number })[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEY(),
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.location,places.types,places.rating",
    },
    body: JSON.stringify({
      textQuery: query,
      pageSize: 10,
      locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: SEARCH_RADIUS_METERS } },
    }),
  });
  if (!res.ok) {
    console.error("[places] search failed", res.status, await res.text());
    return [];
  }
  const data = (await res.json()) as {
    places?: {
      id: string;
      displayName?: { text: string };
      formattedAddress?: string;
      nationalPhoneNumber?: string;
      internationalPhoneNumber?: string;
      websiteUri?: string;
      location: { latitude: number; longitude: number };
      types?: string[];
      rating?: number;
    }[];
  };
  return (data.places ?? [])
    .map((p) => {
      const lat = p.location.latitude;
      const lng = p.location.longitude;
      return {
        placeId: p.id,
        name: p.displayName?.text ?? "Unknown",
        address: p.formattedAddress ?? null,
        phone: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null,
        website: p.websiteUri ?? null,
        lat,
        lng,
        types: p.types ?? [],
        rating: p.rating ?? null,
        distanceMeters: Math.round(haversine(center, { lat, lng })),
      };
    })
    .filter((p) => p.distanceMeters <= SEARCH_RADIUS_METERS)
    // Parks, neighborhoods and landmarks aren't merchants or providers.
    .filter((p) => !p.types.some((t) => NON_BUSINESS_TYPES.has(t)))
    .slice(0, max);
}

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
