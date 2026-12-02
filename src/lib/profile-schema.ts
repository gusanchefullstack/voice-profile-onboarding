import { z } from "zod";

export const CATEGORIES = [
  "restaurants",
  "groceries",
  "supermarkets",
  "landlord",
  "healthcare",
  "transport",
  "utilities",
  "telecom",
  "saas",
  "clothing",
  "entertainment",
  "fitness",
  "other",
] as const;
export const Category = z.enum(CATEGORIES);
export type Category = z.infer<typeof Category>;

/** What Claude extracts from the "Tell me about you" transcript. Nullable = not mentioned. */
export const ExtractedProfileSchema = z.object({
  household: z.array(
    z.object({
      relation: z.string().describe("partner, child, sibling, parent, roommate, pet, ..."),
      name: z.string().nullable(),
      notes: z.string().nullable(),
    }),
  ),
  housing: z.object({
    tenure: z.enum(["owner", "tenant", "living_with_family", "unknown"]),
    landlordOrManager: z.string().nullable().describe("Only if the user named one"),
    notes: z.string().nullable(),
  }),
  transportation: z.array(
    z.object({
      mode: z.enum(["car", "public_transit", "bike", "walk", "rideshare", "motorcycle", "other"]),
      details: z.string().nullable().describe("e.g. 'drives a Honda', 'takes the subway line 1'"),
    }),
  ),
  hobbies: z.array(z.string()),
  routines: z.object({
    weekdays: z.string().nullable(),
    weekends: z.string().nullable(),
  }),
  nextVacation: z
    .object({
      destination: z.string().nullable(),
      when: z.string().nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  subscriptions: z.array(
    z.object({
      name: z.string(),
      category: Category,
    }),
  ),
  currentProviders: z
    .array(z.object({ name: z.string(), category: Category }))
    .describe("Merchants or providers the user said they already use (gym, grocery store, mobile carrier, ...)"),
  dietaryOrHealthNotes: z.string().nullable(),
  summary: z.string().describe("Two or three sentences describing the person, for later personalization"),
  missingTopics: z
    .array(z.enum(["family", "housing", "transportation", "hobbies", "routines", "subscriptions"]))
    .describe("Topics the user did not talk about"),
});
export type ExtractedProfile = z.infer<typeof ExtractedProfileSchema>;

/** Fields the user enters (typed in the form variant, spoken in the voice variant). */
export const BasicProfileSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  phone: z.string().trim().min(5),
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  homeAddress: z.string().trim().min(3),
  homeLat: z.number().nullable(),
  homeLng: z.number().nullable(),
  workAddress: z.string().trim().nullable(),
  workLat: z.number().nullable(),
  workLng: z.number().nullable(),
});
export type BasicProfile = z.infer<typeof BasicProfileSchema>;

export const SaveProfileRequest = BasicProfileSchema.extend({
  variant: z.enum(["form", "voice"]),
  transcript: z.string().trim().min(1, "Tell us a bit about yourself first"),
  startedAt: z.string().datetime(),
  voiceConversationId: z.string().max(100).nullable().optional(),
});
