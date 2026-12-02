"use client";

import {
  ConversationProvider,
  useConversationClientTool,
  useConversationControls,
  useConversationMode,
  useConversationStatus,
} from "@elevenlabs/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ProfileFields } from "@/components/profile-fields";
import { saveProfile, useDraft, type Draft } from "@/components/profile-draft";
import { VoiceSphere } from "@/components/voice-sphere";
import { track } from "@/lib/track";

type Line = { id: string; role: "user" | "agent"; text: string };

/**
 * Variant B: details are typed in the form; an ElevenLabs voice agent runs only the
 * "Tell me about you" conversation. ElevenLabs bills per minute, so the call is kept short
 * and hangs up on its own when the guide is done.
 */
export function VoiceOnboarding({ userName }: { userName: string }) {
  return (
    <ConversationProvider>
      <VoiceSession userName={userName} />
    </ConversationProvider>
  );
}

/** Fields the agent is told about, with spoken labels. */
const FORM_FIELDS = [
  ["firstName", "first name"],
  ["lastName", "last name"],
  ["phone", "phone"],
  ["birthday", "birthday"],
  ["homeAddress", "home address"],
  ["workAddress", "work address"],
] as const;

const REQUIRED: (keyof Draft)[] = ["firstName", "lastName", "phone", "birthday", "homeAddress"];

function describeForm(d: Draft) {
  return FORM_FIELDS.filter(([f]) => d[f]).map(([f, label]) => `${label}: "${d[f]}"`).join("; ") || "nothing yet";
}

const HANGUP_AFTER_FINISH_MS = 1500; // after the goodbye finishes playing
const HANGUP_FALLBACK_MS = 20000; // if the goodbye never comes
const HANGUP_WHEN_HIDDEN_MS = 30000; // tab in the background

function VoiceSession({ userName }: { userName: string }) {
  const router = useRouter();
  const { draft, update } = useDraft();
  const draftRef = useRef<Draft>(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const { startSession, endSession, sendContextualUpdate } = useConversationControls();
  const { status } = useConversationStatus();
  const { mode } = useConversationMode();
  const connected = status === "connected";

  const [lines, setLines] = useState<Line[]>([]);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const startedAt = useRef(new Date());
  const conversationId = useRef<string | null>(null);
  /** What the agent already knows about the form; later edits are sent as contextual updates. */
  const known = useRef<Draft>(draft);

  useEffect(() => track("onboarding_started", {}, "voice"), []);

  const detailsReady = REQUIRED.every((f) => String(draft[f] ?? "").trim());

  /* ---------- the one client tool (name must match scripts/setup-elevenlabs-agent.mts) ---------- */

  useConversationClientTool("finish_onboarding", () => {
    setFinished(true);
    track("voice_finished", {}, "voice");
    return "Done. Say one short goodbye: the user should review the form and press Save. The call ends automatically after that.";
  });

  /* ---------- hang up automatically: every connected minute is billed ---------- */

  // After finish_onboarding: wait for the goodbye to finish playing, then end the call.
  useEffect(() => {
    if (!connected || !finished) return;
    const fallback = setTimeout(() => endSession(), HANGUP_FALLBACK_MS);
    const afterGoodbye = mode === "listening" ? setTimeout(() => endSession(), HANGUP_AFTER_FINISH_MS) : undefined;
    return () => {
      clearTimeout(fallback);
      if (afterGoodbye) clearTimeout(afterGoodbye);
    };
  }, [connected, finished, mode, endSession]);

  // Tab in the background for a while: end the call.
  useEffect(() => {
    if (!connected) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") {
        timer = setTimeout(() => {
          track("voice_hangup_hidden", {}, "voice");
          endSession();
        }, HANGUP_WHEN_HIDDEN_MS);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [connected, endSession]);

  /* ---------- keep the agent informed about on-screen edits (debounced) ---------- */

  useEffect(() => {
    if (!connected) return;
    const t = setTimeout(() => {
      const changes = FORM_FIELDS.filter(([f]) => draft[f] !== known.current[f]).map(
        ([f, label]) => `${label}: ${draft[f] ? `"${draft[f]}"` : "cleared"}`,
      );
      if (!changes.length) return;
      sendContextualUpdate(`Form update: the user edited the form on screen. ${changes.join("; ")}.`);
      known.current = draft;
    }, 1500);
    return () => clearTimeout(t);
  }, [draft, connected, sendContextualUpdate]);

  /* ---------- session ---------- */

  async function start() {
    setError(null);
    setFinished(false);
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const res = await fetch("/api/elevenlabs/signed-url");
      const data = (await res.json()) as { signedUrl?: string; error?: string };
      if (!data.signedUrl) throw new Error(data.error ?? "Could not start the voice session");
      startSession({
        signedUrl: data.signedUrl,
        // Only the greeting uses these. The system prompt stays identical across calls so its cache is reused.
        dynamicVariables: { user_name: draftRef.current.firstName || userName },
        onConnect: ({ conversationId: id }) => {
          conversationId.current = id;
          known.current = draftRef.current;
          // Per-user context goes in as a contextual update, not in the system prompt.
          sendContextualUpdate(`Form status: the user typed these details on screen: ${describeForm(draftRef.current)}.`);
          track("voice_connected", { conversationId: id }, "voice");
        },
        onDisconnect: () => track("voice_disconnected", { conversationId: conversationId.current }, "voice"),
        onError: (message) => setError(String(message)),
        onMessage: (m) => {
          // Agent responses can arrive in parts with the same response_id: keep the latest text.
          const id = m.response_id ?? `e${m.event_id}`;
          setLines((prev) => {
            const i = prev.findIndex((l) => l.id === id);
            const line: Line = { id, role: m.role, text: m.message };
            if (i === -1) return [...prev, line];
            const copy = prev.slice();
            copy[i] = line;
            return copy;
          });
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Microphone permission is needed.");
    }
  }

  const transcript = lines.map((l) => `${l.role === "agent" ? "Agent" : "User"}: ${l.text}`).join("\n");

  async function save() {
    setSaving(true);
    setError(null);
    try {
      if (connected) endSession();
      await saveProfile("voice", draft, transcript, startedAt.current, conversationId.current);
      router.push("/providers");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="card">
        <h2 className="mb-2 font-medium">Your details</h2>
        <ProfileFields draft={draft} update={update} />
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-medium">Tell me about you</h2>
            <p className="text-sm text-zinc-600">
              {connected
                ? mode === "speaking"
                  ? "Guide is speaking…"
                  : "Listening to you…"
                : detailsReady
                  ? "A short chat with the voice guide, about 3 minutes."
                  : "Fill in your details above first, then talk with the guide."}
            </p>
          </div>
          {connected ? (
            <button type="button" className="btn-secondary" onClick={() => endSession()}>
              End
            </button>
          ) : (
            <button type="button" className="btn" onClick={start} disabled={status === "connecting" || !detailsReady}>
              {status === "connecting" ? "Connecting…" : lines.length ? "Resume" : "🎙 Start"}
            </button>
          )}
        </div>
        <VoiceSphere connected={connected} mode={mode} />
        {connected && (
          <p className="text-center text-xs text-zinc-500">
            <span className="text-violet-600">● Guide</span> · <span className="text-emerald-600">● You</span>
          </p>
        )}
        {lines.length > 0 && (
          <div className="max-h-60 space-y-1 overflow-y-auto rounded-lg bg-zinc-50 p-3 text-sm">
            {lines.map((l) => (
              <p key={l.id} className={l.role === "agent" ? "text-zinc-500" : "text-zinc-900"}>
                <span className="font-medium">{l.role === "agent" ? "Guide" : "You"}:</span> {l.text}
              </p>
            ))}
          </div>
        )}
      </section>

      {error && <p className="error">{error}</p>}
      <button
        type="button"
        className={`btn w-full ${finished ? "ring-4 ring-amber-300" : ""}`}
        onClick={save}
        disabled={saving || !transcript || !detailsReady}
      >
        {saving ? "Building your profile…" : "Save and continue"}
      </button>
    </div>
  );
}
