"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ProfileFields } from "@/components/profile-fields";
import { saveProfile, useDraft } from "@/components/profile-draft";
import { VoiceRecorder } from "@/components/voice-recorder";
import { track } from "@/lib/track";

export const ABOUT_TOPICS = [
  "Who you live with: partner, kids, siblings, pets",
  "Whether you own or rent your home",
  "How you get around: car, public transport, bike",
  "Your routine on weekdays and weekends, including hobbies",
  "Subscriptions you pay for: streaming, gym, apps",
];

/** Variant A: typed fields + one voice recording for "Tell me about you". */
export function FormOnboarding() {
  const router = useRouter();
  const { draft, update } = useDraft();
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const startedAt = useRef(new Date());

  useEffect(() => track("onboarding_started", {}, "form"), []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveProfile("form", draft, transcript, startedAt.current);
      router.push("/providers");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <section className="card">
        <h2 className="mb-2 font-medium">Your details</h2>
        <ProfileFields draft={draft} update={update} />
      </section>

      <section className="card space-y-3">
        <h2 className="font-medium">Tell me about you</h2>
        <p className="text-sm text-zinc-600">Press record and talk for a minute or two. Some ideas:</p>
        <ul className="list-inside list-disc text-sm text-zinc-600">
          {ABOUT_TOPICS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <VoiceRecorder
          onText={(text, seconds) => {
            setTranscript((prev) => (prev ? `${prev}\n${text}` : text));
            track("about_me_recorded", { seconds, chars: text.length }, "form");
          }}
        />
        <textarea
          className="input min-h-32"
          placeholder="Your words will appear here. You can correct them before saving."
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
        />
      </section>

      {error && <p className="error">{error}</p>}
      <button className="btn w-full" disabled={saving || !transcript.trim()}>
        {saving ? "Building your profile…" : "Save and continue"}
      </button>
    </form>
  );
}
