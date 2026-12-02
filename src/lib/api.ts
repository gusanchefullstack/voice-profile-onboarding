import { getSession } from "@/lib/auth";

export async function requireUser() {
  const session = await getSession();
  if (!session) return { user: null, error: Response.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  return { user: session.user, error: null } as const;
}
