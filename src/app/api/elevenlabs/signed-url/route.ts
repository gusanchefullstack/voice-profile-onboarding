import { elevenlabs } from "@/lib/elevenlabs";
import { requireUser } from "@/lib/api";

/** Short-lived signed URL so the browser can talk to the agent without seeing our API key. */
export async function GET() {
  const { error } = await requireUser();
  if (error) return error;
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) return Response.json({ error: "ELEVENLABS_AGENT_ID is not set. Run pnpm setup:agent." }, { status: 500 });
  const { signedUrl } = await elevenlabs().conversationalAi.conversations.getSignedUrl({ agentId });
  return Response.json({ signedUrl });
}
