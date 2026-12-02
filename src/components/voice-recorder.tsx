"use client";

import { useRef, useState } from "react";

/** Records audio in the browser, sends it to /api/transcribe (ElevenLabs Scribe), returns text. */
export function VoiceRecorder({ onText }: { onText: (text: string, seconds: number) => void }) {
  const [state, setState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const started = useRef(0);

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setState("transcribing");
        const seconds = Math.round((Date.now() - started.current) / 1000);
        const body = new FormData();
        body.append("audio", new Blob(chunks, { type: rec.mimeType }), "about-me.webm");
        try {
          const res = await fetch("/api/transcribe", { method: "POST", body });
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error ?? "Transcription failed");
          }
          const { text } = (await res.json()) as { text: string };
          onText(text, seconds);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Transcription failed");
        } finally {
          setState("idle");
        }
      };
      recorder.current = rec;
      started.current = Date.now();
      rec.start();
      setState("recording");
    } catch {
      setError("Microphone permission is needed to record.");
    }
  }

  return (
    <div className="flex items-center gap-3">
      {state === "recording" ? (
        <button type="button" className="btn bg-red-600 hover:bg-red-500" onClick={() => recorder.current?.stop()}>
          ■ Stop recording
        </button>
      ) : (
        <button type="button" className="btn" onClick={start} disabled={state === "transcribing"}>
          {state === "transcribing" ? "Transcribing…" : "🎙 Record"}
        </button>
      )}
      {state === "recording" && <span className="animate-pulse text-sm text-red-600">Listening…</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
