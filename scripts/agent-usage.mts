/**
 * Usage and cost of the voice agent's conversations, from ElevenLabs.
 *   pnpm agent:usage            (summary per conversation)
 *   pnpm agent:usage --raw      (also print the full charging object)
 *   pnpm agent:usage --sync     (also write duration and cost onto the matching profile rows)
 */
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { neon } from "@neondatabase/serverless";

async function main() {
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!process.env.ELEVENLABS_API_KEY || !agentId) throw new Error("Set ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID in .env.local");
  const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
  const raw = process.argv.includes("--raw");
  const sql = process.argv.includes("--sync") ? neon(process.env.DATABASE_URL!) : null;
  let synced = 0;

  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await client.conversationalAi.conversations.list({ agentId, pageSize: 100, cursor });
    ids.push(...page.conversations.map((c) => c.conversationId));
    cursor = page.hasMore ? page.nextCursor : undefined;
  } while (cursor);

  const agent = await client.conversationalAi.agents.get(agentId);
  const promptChars = agent.conversationConfig.agent?.prompt?.prompt?.length ?? 0;
  console.log(`Agent ${agentId}: ${ids.length} conversations, system prompt ≈ ${Math.round(promptChars / 4)} tokens (${promptChars} chars)\n`);

  let totSecs = 0, totCredits = 0, totUsd = 0;
  for (const id of ids) {
    const c = await client.conversationalAi.conversations.get(id);
    const m = c.metadata;
    const ch = m.charging;
    totSecs += m.callDurationSecs;
    totCredits += m.cost ?? 0;
    totUsd += m.costFiat ?? 0;
    const llm = ch?.llmUsage?.irreversibleGeneration?.modelUsage ?? {};
    console.log(
      [
        `${id}  ${c.status}`,
        `  duration ${m.callDurationSecs}s · turns user ${c.userMessageCount ?? "?"} / agent ${c.agentMessageCount ?? "?"} · transcript entries ${c.transcript.length}`,
        `  credits ${m.cost ?? "?"} · fiat $${m.costFiat ?? "?"} · call ${ch?.callCharge ?? "?"} · llm charge ${ch?.llmCharge ?? "?"} (llm price $${ch?.llmPrice ?? "?"}) · platform ${ch?.platformCharge ?? "?"} · tier ${ch?.tier ?? "?"}`,
        `  free minutes used ${ch?.freeMinutesConsumed ?? 0} · free LLM $ used ${ch?.freeLlmDollarsConsumed ?? 0} · voice surcharge ${ch?.voiceSurchargeCharge ?? 0}`,
        `  llm tokens by model: ${JSON.stringify(llm)}`,
        `  tts: ${JSON.stringify(ch?.ttsUsage ?? {})}`,
        `  asr: ${JSON.stringify(ch?.asrUsage ?? {})}`,
        `  analysis: ${JSON.stringify(ch?.analysis ?? {})}`,
      ].join("\n"),
    );
    if (raw) console.log(JSON.stringify(ch, null, 2));
    if (sql) {
      const rows = await sql`update profile set voice_duration_secs = ${m.callDurationSecs}, voice_cost_credits = ${m.cost ?? null},
        voice_cost_usd = ${m.costFiat ?? null} where voice_conversation_id = ${id} returning user_id`;
      synced += rows.length;
    }
    console.log();
  }
  if (ids.length)
    console.log(`TOTAL ${ids.length} calls · ${(totSecs / 60).toFixed(1)} min · ${totCredits} credits · $${totUsd.toFixed(4)} · avg ${(totCredits / ids.length).toFixed(0)} credits/call, ${(totCredits / Math.max(1, totSecs / 60)).toFixed(0)} credits/min`);
  if (sql) console.log(`Synced cost onto ${synced} profile(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
