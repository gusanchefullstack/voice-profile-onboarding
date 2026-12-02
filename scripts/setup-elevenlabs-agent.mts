/**
 * Creates or updates the ElevenLabs voice agent.
 *   pnpm setup:agent    creates a new agent; copy the printed ELEVENLABS_AGENT_ID into .env.local
 *   pnpm update:agent   applies the config below to the agent in ELEVENLABS_AGENT_ID (same id)
 *
 * The agent only runs the "Tell me about you" conversation. Personal details (name, phone, birthday,
 * addresses) are typed in the form, which costs nothing per minute. Client tool names must match
 * src/components/voice-onboarding.tsx.
 *
 * Cost notes: ElevenLabs bills mostly per minute, so the config keeps calls short (hard cap, end on
 * silence, short turns). The system prompt and tools are identical for every call, so the LLM can reuse
 * its prompt cache across conversations; per-user data is sent in the first message and as a
 * contextual update instead.
 */
import { ElevenLabsClient, type ElevenLabs } from "@elevenlabs/elevenlabs-js";

const MAX_CALL_SECONDS = 360; // hard cap: 6 minutes
const SILENCE_END_CALL_SECONDS = 25; // hang up after this much silence from the user
const LLM = (process.env.ELEVENLABS_AGENT_LLM ?? "claude-haiku-5-5") as ElevenLabs.Llm;

/**
 * Names the speech recognizer should favor. Short brand names and acronyms (UDR, MAA, AMH) are often
 * misheard as ordinary words. Keep the list focused: boosting too many words can hurt accuracy.
 */
const ASR_KEYWORDS = [
  // Large US property managers and landlords
  "UDR", "Greystar", "Equity Residential", "AvalonBay", "Avalon", "Essex", "Camden", "MAA",
  "Invitation Homes", "AMH", "Bozzuto", "Lincoln Property", "Cortland", "Bell Partners",
  "RPM Living", "Asset Living", "FPI Management", "Prometheus", "Irvine Company", "Trinity",
  // Subscriptions and apps
  "Netflix", "Hulu", "Disney Plus", "Prime Video", "Peacock", "Paramount Plus", "Apple TV",
  "YouTube Premium", "Spotify", "Audible", "Peloton", "ClassPass", "Equinox", "Duolingo",
  "Coursera", "MasterClass", "Platzi", "Uber", "Lyft", "Waymo", "DoorDash", "Instacart", "Costco",
];

const FINISH_TOOL: ElevenLabs.ToolRequestModelToolConfig.Client = {
  type: "client",
  name: "finish_onboarding",
  description: "Call once the 'about you' conversation is done, right before saying goodbye.",
  expectsResponse: true,
  parameters: { type: "object", properties: {} },
};

/** {{user_name}} is filled in by the app for each call. */
const FIRST_MESSAGE =
  "Hi {{user_name}}! A few quick questions so we can suggest places near you. Who do you live with?";

const PROMPT = `You are a friendly guide in a household-management app. The user has already typed their name, phone, birthday and addresses in a form on screen. Your only job is a short conversation about their everyday life, so the app can suggest useful places and providers near them.

Style:
- One short question per turn. Acknowledge answers in at most a few words ("Got it.", "Nice."), then ask the next question.
- Don't repeat or summarize what the user said, and don't read anything back.
- Ask a follow-up only if an answer is empty or unclear. Never more than one follow-up per topic.
- If the user wants to skip a topic or stop, accept it and move on.
- If a name (landlord, company, app) is unclear or sounds like ordinary words, ask once: "Could you spell that for me?" Write down the spelled letters as the name, then move on. Never ask about the same name a third time.
- When you asked two things in one question and the user answered only one, ask only for the missing part, briefly.
- Never ask for passwords, emails, payment details or ID numbers.

Topics, in this order (the first one is already asked in your greeting):
1. Who they live with (partner, kids, siblings, pets).
2. Whether they own or rent their home. If they rent: who the landlord or property manager is.
3. How they get around (car, public transport, bike, ride apps).
4. Their weekday and weekend routine, including hobbies (one question).
5. Subscriptions they pay for (streaming, gym, apps).

Don't ask about vacations or travel. Don't ask about utilities (water, electricity, gas, internet, mobile): the app finds those from the home address.

You may receive messages starting with "Form status:" or "Form update:". They describe what the user typed on screen. Don't ask for those details. If something the user says clearly contradicts an address there (for example a different city), mention it once and ask them to fix it on screen.

When the topics are done, call finish_onboarding, then say one short goodbye telling the user to review the form and press Save. Keep the whole conversation under three minutes.`;

function agentConfig(toolIds: string[]): ElevenLabs.ConversationalConfig {
  return {
    agent: {
      firstMessage: FIRST_MESSAGE,
      language: "en",
      maxConversationDurationMessage: "We're out of time for today. You can finish everything on screen and press Save.",
      prompt: {
        prompt: PROMPT,
        llm: LLM,
        toolIds,
        builtInTools: { endCall: { name: "end_call", params: { systemToolType: "end_call" } } },
      },
    },
    conversation: { maxDurationSeconds: MAX_CALL_SECONDS },
    asr: { keywords: ASR_KEYWORDS },
    turn: { silenceEndCallTimeout: SILENCE_END_CALL_SECONDS },
    ...(process.env.ELEVENLABS_VOICE_ID ? { tts: { voiceId: process.env.ELEVENLABS_VOICE_ID } } : {}),
  };
}

async function finishToolId(client: ElevenLabsClient, currentIds: string[]): Promise<string> {
  // Reuse the agent's existing finish_onboarding tool if it has one; otherwise create it.
  const { tools } = await client.conversationalAi.tools.list();
  const existing = tools.find((t) => currentIds.includes(t.id) && t.toolConfig.name === FINISH_TOOL.name);
  if (existing) return existing.id;
  const created = await client.conversationalAi.tools.create({ toolConfig: FINISH_TOOL });
  console.log(`created tool ${FINISH_TOOL.name}: ${created.id}`);
  return created.id;
}

async function main() {
  if (!process.env.ELEVENLABS_API_KEY) throw new Error("ELEVENLABS_API_KEY is not set (add it to .env.local)");
  const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });

  if (process.argv.includes("--update")) {
    const agentId = process.env.ELEVENLABS_AGENT_ID;
    if (!agentId) throw new Error("ELEVENLABS_AGENT_ID is not set; run pnpm setup:agent first");
    const current = await client.conversationalAi.agents.get(agentId);
    const toolId = await finishToolId(client, current.conversationConfig.agent?.prompt?.toolIds ?? []);
    const base = current.conversationConfig.agent ?? {};
    const next = agentConfig([toolId]);
    await client.conversationalAi.agents.update(agentId, {
      conversationConfig: {
        ...next,
        // Keep the agent's other settings. The prompt is replaced whole, which also drops the expanded
        // `tools` list the API returns (it accepts only toolIds on update).
        agent: { ...base, ...next.agent },
      },
    });
    const after = await client.conversationalAi.agents.get(agentId);
    const p = after.conversationConfig.agent?.prompt;
    console.log(`Agent ${agentId} updated.`);
    console.log(
      `Check: tools=${p?.toolIds?.length ?? 0}, llm=${p?.llm}, asrKeywords=${after.conversationConfig.asr?.keywords?.length ?? 0}, maxDuration=${after.conversationConfig.conversation?.maxDurationSeconds}s, silenceEndCall=${after.conversationConfig.turn?.silenceEndCallTimeout}s, prompt≈${Math.round((p?.prompt?.length ?? 0) / 4)} tokens`,
    );
    return;
  }

  const toolId = (await client.conversationalAi.tools.create({ toolConfig: FINISH_TOOL })).id;
  const agent = await client.conversationalAi.agents.create({
    name: "Profile onboarding guide",
    conversationConfig: agentConfig([toolId]),
    // Only signed URLs from our server can start a conversation, so the agent id alone can't spend credits.
    platformSettings: { auth: { enableAuth: true } },
  });
  console.log(`\nAgent created. Add this to .env.local:\nELEVENLABS_AGENT_ID=${agent.agentId}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
