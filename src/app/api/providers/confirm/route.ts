import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/api";
import { MAX_SUGGESTIONS, type Suggestion } from "@/lib/suggest-providers";

const Body = z.object({ runId: z.string().uuid(), candidateIds: z.array(z.string()).max(MAX_SUGGESTIONS) });

export async function POST(req: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = Body.safeParse(await req.json());
  if (!body.success) return Response.json({ error: "Invalid body" }, { status: 400 });

  // Provider data comes from the stored run, never from the client.
  const [run] = await db
    .select()
    .from(schema.suggestionRun)
    .where(and(eq(schema.suggestionRun.id, body.data.runId), eq(schema.suggestionRun.userId, user.id)));
  if (!run) return Response.json({ error: "Suggestion run not found" }, { status: 404 });

  const wanted = new Set(body.data.candidateIds);
  const chosen = ((run.suggestions as Suggestion[]) ?? []).filter((s) => wanted.has(s.candidateId));

  for (const s of chosen) {
    const row = {
      name: s.name,
      phone: s.phone,
      address: s.address,
      category: s.category,
      serviceType: s.serviceType ?? null,
      website: s.website,
      lat: s.lat,
      lng: s.lng,
      googlePlaceId: s.googlePlaceId,
      source: s.source,
      verified: s.verified,
    };
    let providerId: string;
    if (s.googlePlaceId) {
      const [saved] = await db
        .insert(schema.provider)
        .values(row)
        .onConflictDoUpdate({ target: schema.provider.googlePlaceId, set: { phone: row.phone, address: row.address, website: row.website } })
        .returning({ id: schema.provider.id });
      providerId = saved.id;
    } else {
      // LLM-inferred providers (utilities, telecom, SaaS): reuse by name + category.
      const [existing] = await db
        .select({ id: schema.provider.id })
        .from(schema.provider)
        .where(and(eq(schema.provider.name, s.name), eq(schema.provider.category, s.category)));
      providerId = existing?.id ?? (await db.insert(schema.provider).values(row).returning({ id: schema.provider.id }))[0].id;
    }
    await db
      .insert(schema.userProvider)
      .values({ userId: user.id, providerId, reason: s.reason, anchor: s.anchor, distanceMeters: s.distanceMeters })
      .onConflictDoNothing();
  }

  await db.update(schema.suggestionRun).set({ acceptedCount: chosen.length }).where(eq(schema.suggestionRun.id, run.id));
  await db.insert(schema.onboardingEvent).values({
    userId: user.id,
    type: "providers_confirmed",
    payload: { shown: (run.suggestions as Suggestion[]).length, accepted: chosen.length },
  });
  return Response.json({ saved: chosen.length });
}
