import { z } from "zod";
import { structured } from "@/lib/claude";
import { searchPlaces } from "@/lib/google";
import { Category, type ExtractedProfile } from "@/lib/profile-schema";
import { priorityOf, type ServiceType, type Suggestion } from "@/lib/provider-types";

export type { Suggestion } from "@/lib/provider-types";

export const MAX_SUGGESTIONS = 25;
const MAX_LOCAL_SEARCHES = 14;
const MAX_NON_LOCAL = 6;

type Anchor = { lat: number; lng: number; address: string };

/* ---------------- Step A1: household services for the home address (always suggested) ---------------- */

const ServiceProvider = z.object({
  name: z.string(),
  website: z.string().nullable().describe("Official website, e.g. https://www.comed.com. Null if unsure."),
  phone: z.string().nullable().describe("Customer service phone. Null if unsure; never invent one."),
  why: z.string().describe("One short sentence for the user"),
});

const HouseholdSchema = z.object({
  landlord: ServiceProvider.nullable().describe("Only if the user named their landlord or property manager"),
  water: ServiceProvider,
  energy: ServiceProvider.describe("Electricity provider"),
  naturalGas: ServiceProvider.nullable().describe("Null if piped natural gas is not normally available at this address"),
  internet: z.array(ServiceProvider).describe("1 or 2 home internet providers that serve this address"),
  mobile: z.array(ServiceProvider).describe("1 or 2 mobile carriers with good coverage there"),
  healthcare: z
    .array(
      ServiceProvider.extend({
        kind: z.enum(["care_network", "health_insurer", "public_program", "public_health"]),
      }),
    )
    .describe("2 to 4 health coverage and care options for a resident of that area"),
});

const HOUSEHOLD_SYSTEM = `You identify the household service providers for a home address, for a new user of a household-management app.

- Water, electricity and natural gas: name the company or municipal utility that normally serves that city, county or ZIP code. In deregulated markets, give the local distribution utility.
- Internet and mobile: if the user already named a provider, list that one first. Otherwise list the most common choices at that location.
- Landlord: only when the profile names one. Never guess.
- Healthcare: 2 to 4 options a resident of that area could use, as a mix of:
  - care_network: the main integrated care provider there, if any (e.g. Kaiser Permanente in California).
  - health_insurer: one large private insurer available in that state (e.g. Cigna, Blue Shield, UnitedHealthcare).
  - public_program: the public coverage that could apply, by its official name in that state (e.g. Medi-Cal is California's Medicaid). Include Medicare only if the user is 65 or older; if the age is unknown, don't include it.
  - public_health: the city or county public health department or health network (e.g. San Francisco Health Network).
  Write "why" neutrally ("available to residents of San Francisco"). Don't assume the user's income, health or eligibility, and don't mention them.
- Never invent phone numbers or URLs. Use null if you are not sure.`;

/* ---------------- Step A2: local searches + other non-local providers ---------------- */

const PlanSchema = z.object({
  localSearches: z
    .array(
      z.object({
        category: Category,
        query: z.string().describe("Google Maps text query, e.g. 'Whole Foods', 'family restaurant', 'movie theater'"),
        anchor: z.enum(["home", "work"]),
        why: z.string(),
      }),
    )
    .describe(`At most ${MAX_LOCAL_SEARCHES}. Merchants that must be physically near the user.`),
  nonLocal: z
    .array(
      z.object({
        name: z.string(),
        category: Category,
        website: z.string().nullable(),
        phone: z.string().nullable(),
        why: z.string(),
      }),
    )
    .describe(`At most ${MAX_NON_LOCAL}. Online services the user pays for or would use: streaming, SaaS, ride or transit apps.`),
});

const PLAN_SYSTEM = `You plan merchant and provider suggestions for a new user of a household-management app.
Landlord, water, electricity, natural gas, internet, mobile, health insurers and public health programs are handled separately: do not include them. Nearby clinics, pharmacies or doctors are fine as local searches.

- Always plan searches for supermarkets near home, restaurants that fit the profile, and entertainment (cinema, venues, activities for their hobbies or family).
- Then add what the profile suggests: health, fitness, pets, transport, kids, and so on.
- Base every search on something in the profile, and prefer merchants the user already named.
- Never invent phone numbers or websites. Use null if you are not sure.`;

/* ---------------- Step C: rank the rest ---------------- */

const RankSchema = z.object({
  picks: z.array(z.object({ candidateId: z.string(), reason: z.string().describe("One short sentence, addressed to the user") })),
});

const rankSystem = (slots: number) => `You choose which merchants to suggest to a user, from a list of candidates.
- Pick at most ${slots}. Fewer is fine.
- Order of importance: nearby healthcare (clinics, pharmacies), then supermarkets and groceries, then restaurants, then entertainment, then anything else.
- Avoid near-duplicates (several branches of the same chain, two similar restaurants).
- Only use candidateIds from the list.
- The reason must tie the pick to the profile, e.g. "Close to your office, and you said you climb twice a week".`;

export async function suggestProviders(input: {
  profile: ExtractedProfile;
  home: Anchor | null;
  work: Anchor | null;
  /** From the birthday; only used to decide whether Medicare applies. */
  age?: number | null;
}): Promise<{ plan: unknown; suggestions: Suggestion[] }> {
  const { profile, home, work, age } = input;
  const profileJson = JSON.stringify(profile, null, 2);

  const [household, plan] = await Promise.all([
    structured({
      system: HOUSEHOLD_SYSTEM,
      schema: HouseholdSchema,
      effort: "medium",
      user: `Home address: ${home?.address ?? "unknown"}
User's age: ${age ?? "unknown"}

<profile>
${profileJson}
</profile>`,
    }),
    structured({
      system: PLAN_SYSTEM,
      schema: PlanSchema,
      effort: "medium",
      user: `Home address: ${home?.address ?? "unknown"}
Work address: ${work?.address ?? "unknown"}

<profile>
${profileJson}
</profile>`,
    }),
  ]);

  /* Always-suggested household services. */
  const fixed: Suggestion[] = [];
  const addService = (p: z.infer<typeof ServiceProvider>, category: Category, serviceType: ServiceType | null, id: string) =>
    fixed.push({
      candidateId: id,
      name: p.name,
      category,
      serviceType,
      phone: p.phone,
      address: null,
      website: p.website,
      lat: null,
      lng: null,
      googlePlaceId: null,
      source: "llm_inferred",
      verified: false,
      anchor: "home",
      distanceMeters: null,
      reason: p.why,
    });
  if (household.landlord) addService(household.landlord, "landlord", null, "svc:landlord");
  addService(household.water, "utilities", "water", "svc:water");
  addService(household.energy, "utilities", "energy", "svc:energy");
  if (household.naturalGas) addService(household.naturalGas, "utilities", "natural_gas", "svc:natural_gas");
  household.internet.slice(0, 2).forEach((p, i) => addService(p, "telecom", "internet", `svc:internet:${i}`));
  household.mobile.slice(0, 2).forEach((p, i) => addService(p, "telecom", "mobile", `svc:mobile:${i}`));
  household.healthcare
    .filter((p) => p.kind !== "public_program" || !/medicare/i.test(p.name) || (age ?? 0) >= 65) // Medicare only at 65+
    .slice(0, 4)
    .forEach((p, i) => addService(p, "healthcare", p.kind, `svc:health:${i}`));

  /* Step B: run the searches in code (deterministic, capped). */
  const anchors = { home, work };
  const results = await Promise.all(
    plan.localSearches.slice(0, MAX_LOCAL_SEARCHES).map(async (s) => {
      const anchor = anchors[s.anchor] ?? home ?? work;
      if (!anchor) return [];
      const places = await searchPlaces(s.query, anchor, 4);
      return places.map((p) => ({ ...p, search: s, anchorName: anchor === work ? ("work" as const) : ("home" as const) }));
    }),
  );

  const candidates = new Map<string, Omit<Suggestion, "reason"> & { why: string }>();
  for (const p of results.flat()) {
    const id = `place:${p.placeId}`;
    if (candidates.has(id)) continue;
    candidates.set(id, {
      candidateId: id,
      name: p.name,
      category: p.search.category,
      serviceType: null,
      phone: p.phone,
      address: p.address,
      website: p.website,
      lat: p.lat,
      lng: p.lng,
      googlePlaceId: p.placeId,
      source: "google_places",
      verified: true,
      anchor: p.anchorName,
      distanceMeters: p.distanceMeters,
      why: p.search.why,
    });
  }
  plan.nonLocal.slice(0, MAX_NON_LOCAL).forEach((n, i) => {
    const id = `llm:${i}`;
    candidates.set(id, {
      candidateId: id,
      name: n.name,
      category: n.category,
      serviceType: null,
      phone: n.phone,
      address: null,
      website: n.website,
      lat: null,
      lng: null,
      googlePlaceId: null,
      source: "llm_inferred",
      verified: false,
      anchor: "none",
      distanceMeters: null,
      why: n.why,
    });
  });

  const slots = Math.max(0, MAX_SUGGESTIONS - fixed.length);
  const picked: Suggestion[] = [];
  if (candidates.size > 0 && slots > 0) {
    const { picks } = await structured({
      system: rankSystem(slots),
      schema: RankSchema,
      effort: "medium",
      user: `<profile_summary>${profile.summary}</profile_summary>

<candidates>
${[...candidates.values()]
  .map((c) =>
    JSON.stringify({ candidateId: c.candidateId, name: c.name, category: c.category, distanceMeters: c.distanceMeters, near: c.anchor, whySearched: c.why }),
  )
  .join("\n")}
</candidates>`,
    });
    const seen = new Set<string>();
    for (const pick of picks) {
      const c = candidates.get(pick.candidateId);
      if (!c || seen.has(c.candidateId)) continue;
      seen.add(c.candidateId);
      const { why, ...rest } = c;
      void why;
      picked.push({ ...rest, reason: pick.reason });
      if (picked.length >= slots) break;
    }
  }

  // Stable sort keeps the ranker's order inside each priority group.
  const suggestions = [...fixed, ...picked].sort((a, b) => priorityOf(a) - priorityOf(b));
  return { plan: { household, ...plan }, suggestions };
}
