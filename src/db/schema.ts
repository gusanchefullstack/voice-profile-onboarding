import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { ExtractedProfile } from "@/lib/profile-schema";

/* ----------------------------- Better Auth ----------------------------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/* ------------------------------ Profile ------------------------------- */

export const onboardingVariant = pgEnum("onboarding_variant", ["form", "voice"]);

export const profile = pgTable("profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  variant: onboardingVariant("variant").notNull(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone"),
  birthday: text("birthday"), // ISO yyyy-mm-dd
  homeAddress: text("home_address"),
  homeLat: doublePrecision("home_lat"),
  homeLng: doublePrecision("home_lng"),
  workAddress: text("work_address"),
  workLat: doublePrecision("work_lat"),
  workLng: doublePrecision("work_lng"),
  /** Raw transcript(s) gathered by voice. */
  transcript: text("transcript"),
  /** Structured profile extracted by Claude (household, housing, commute, hobbies, ...). */
  extracted: jsonb("extracted").$type<ExtractedProfile>(),
  /** ElevenLabs conversation (voice variant). Cost columns are filled by `pnpm agent:usage --sync`. */
  voiceConversationId: text("voice_conversation_id"),
  voiceDurationSecs: integer("voice_duration_secs"),
  voiceCostCredits: integer("voice_cost_credits"),
  voiceCostUsd: doublePrecision("voice_cost_usd"),
  onboardingStartedAt: timestamp("onboarding_started_at"),
  onboardingCompletedAt: timestamp("onboarding_completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/* ----------------------------- Providers ------------------------------ */

export const providerCategory = pgEnum("provider_category", [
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
]);

export const provider = pgTable("provider", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Not available from Places APIs; filled manually or by the merchant later. */
  taxId: text("tax_id"),
  phone: text("phone"),
  address: text("address"),
  category: providerCategory("category").notNull(),
  /** water | energy | natural_gas | internet | mobile, for household services. */
  serviceType: text("service_type"),
  website: text("website"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  googlePlaceId: text("google_place_id").unique(),
  /** "google_places" = found near the user; "llm_inferred" = named by Claude (utilities, telecom, SaaS). */
  source: text("source").notNull(),
  verified: boolean("verified").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Providers the user confirmed. */
export const userProvider = pgTable(
  "user_provider",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => provider.id, { onDelete: "cascade" }),
    reason: text("reason"),
    anchor: text("anchor"), // home | work | none
    distanceMeters: integer("distance_meters"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.providerId] })],
);

/** Every suggestion run, so the experiment can measure acceptance rate. */
export const suggestionRun = pgTable("suggestion_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  plan: jsonb("plan"),
  suggestions: jsonb("suggestions"),
  acceptedCount: integer("accepted_count"),
  latencyMs: integer("latency_ms"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/* --------------------------- Experiment log --------------------------- */

export const onboardingEvent = pgTable("onboarding_event", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  variant: onboardingVariant("variant"),
  type: text("type").notNull(),
  payload: jsonb("payload"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
