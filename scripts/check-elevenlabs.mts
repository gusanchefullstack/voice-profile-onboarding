/** Health check for the ElevenLabs setup: agent, signed URL and speech-to-text. pnpm check:elevenlabs */
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
const agentId = process.env.ELEVENLABS_AGENT_ID!;

async function check(name: string, fn: () => Promise<string>) {
  try {
    console.log(`OK    ${name}: ${await fn()}`);
  } catch (e) {
    const err = e as { statusCode?: number; body?: unknown; message?: string };
    console.log(`FAIL  ${name}: ${err.statusCode ?? ""} ${JSON.stringify(err.body ?? err.message)}`);
  }
}

/** One second of silence as a 16 kHz mono WAV, enough to exercise the endpoint. */
function silentWav() {
  const rate = 16000, n = rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  return new Blob([buf], { type: "audio/wav" });
}

await check("agent exists", async () => {
  const a = await client.conversationalAi.agents.get(agentId);
  return `${a.name} · llm=${a.conversationConfig.agent?.prompt?.llm} · tools=${a.conversationConfig.agent?.prompt?.toolIds?.length}`;
});
await check("signed URL", async () => {
  const { signedUrl } = await client.conversationalAi.conversations.getSignedUrl({ agentId });
  return signedUrl ? "issued" : "empty";
});
await check("speech-to-text (scribe_v2)", async () => {
  const r = await client.speechToText.convert({ modelId: "scribe_v2", file: silentWav() });
  return `ok, text=${JSON.stringify("text" in r ? r.text : r)}`;
});
