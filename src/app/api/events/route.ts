import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/api";

const Body = z.object({
  type: z.string().max(64),
  variant: z.enum(["form", "voice"]).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

/** Experiment telemetry: field edits, voice tool calls, abandon, etc. */
export async function POST(req: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = Body.safeParse(await req.json());
  if (!body.success) return Response.json({ error: "Invalid body" }, { status: 400 });
  await db.insert(schema.onboardingEvent).values({ userId: user.id, ...body.data });
  return new Response(null, { status: 204 });
}
