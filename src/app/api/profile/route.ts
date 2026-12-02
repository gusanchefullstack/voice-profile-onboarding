import { db, schema } from "@/db";
import { requireUser } from "@/lib/api";
import { extractProfile } from "@/lib/extract-profile";
import { geocode } from "@/lib/google";
import { SaveProfileRequest } from "@/lib/profile-schema";

export const maxDuration = 120;

export async function POST(req: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  const parsed = SaveProfileRequest.safeParse(await req.json());
  if (!parsed.success) {
    return Response.json({ error: "Invalid profile", issues: parsed.error.issues }, { status: 400 });
  }
  const { variant, transcript, startedAt, voiceConversationId, ...basic } = parsed.data;

  // The client geocodes on blur, which can lose the race with Save. Fill missing coordinates here
  // so both variants reach the provider step with the same data.
  for (const kind of ["home", "work"] as const) {
    const address = basic[`${kind}Address`];
    if (address && (basic[`${kind}Lat`] == null || basic[`${kind}Lng`] == null)) {
      const r = await geocode({ address }).catch(() => null);
      if (r) {
        basic[`${kind}Lat`] = r.lat;
        basic[`${kind}Lng`] = r.lng;
      }
    }
  }

  const t0 = Date.now();
  const extracted = await extractProfile(basic, transcript);
  const extractionMs = Date.now() - t0;

  const values = {
    userId: user.id,
    variant,
    ...basic,
    transcript,
    voiceConversationId: voiceConversationId ?? null,
    extracted,
    onboardingStartedAt: new Date(startedAt),
    onboardingCompletedAt: new Date(),
    updatedAt: new Date(),
  };
  await db.insert(schema.profile).values(values).onConflictDoUpdate({ target: schema.profile.userId, set: values });
  await db.insert(schema.onboardingEvent).values({
    userId: user.id,
    variant,
    type: "profile_saved",
    payload: {
      extractionMs,
      durationMs: Date.now() - new Date(startedAt).getTime(),
      transcriptChars: transcript.length,
      missingTopics: extracted.missingTopics,
    },
  });
  return Response.json({ extracted });
}
