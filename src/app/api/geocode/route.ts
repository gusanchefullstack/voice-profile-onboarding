import { z } from "zod";
import { requireUser } from "@/lib/api";
import { geocode } from "@/lib/google";

const Body = z.union([z.object({ address: z.string().min(3) }), z.object({ lat: z.number(), lng: z.number() })]);

export async function POST(req: Request) {
  const { error } = await requireUser();
  if (error) return error;
  const body = Body.safeParse(await req.json());
  if (!body.success) return Response.json({ error: "Invalid body" }, { status: 400 });
  const result = await geocode(body.data);
  if (!result) return Response.json({ error: "Address not found" }, { status: 404 });
  return Response.json(result);
}
