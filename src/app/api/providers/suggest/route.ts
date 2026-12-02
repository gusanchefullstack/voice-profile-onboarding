import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/api";
import { suggestProviders } from "@/lib/suggest-providers";

export const maxDuration = 180;

function ageFrom(birthday: string | null) {
  if (!birthday) return null;
  const b = new Date(`${birthday}T00:00:00Z`);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) age--;
  return age;
}

export async function POST() {
  const { user, error } = await requireUser();
  if (error) return error;
  const [p] = await db.select().from(schema.profile).where(eq(schema.profile.userId, user.id));
  if (!p?.extracted) return Response.json({ error: "Complete your profile first" }, { status: 400 });

  const [recent] = await db
    .select()
    .from(schema.suggestionRun)
    .where(
      and(
        eq(schema.suggestionRun.userId, user.id),
        isNull(schema.suggestionRun.acceptedCount),
        gt(schema.suggestionRun.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
      ),
    )
    .orderBy(desc(schema.suggestionRun.createdAt))
    .limit(1);
  if (recent) return Response.json({ runId: recent.id, suggestions: recent.suggestions, latencyMs: recent.latencyMs, reused: true });

  const t0 = Date.now();
  const { plan, suggestions } = await suggestProviders({
    profile: p.extracted,
    home: p.homeLat != null && p.homeLng != null ? { lat: p.homeLat, lng: p.homeLng, address: p.homeAddress ?? "" } : null,
    age: ageFrom(p.birthday),
    work: p.workLat != null && p.workLng != null ? { lat: p.workLat, lng: p.workLng, address: p.workAddress ?? "" } : null,
  });
  const latencyMs = Date.now() - t0;

  const [run] = await db
    .insert(schema.suggestionRun)
    .values({ userId: user.id, plan, suggestions, latencyMs })
    .returning({ id: schema.suggestionRun.id });
  return Response.json({ runId: run.id, suggestions, latencyMs });
}
