import { elevenlabs } from "@/lib/elevenlabs";
import { requireUser } from "@/lib/api";

/** Speech-to-text for the form variant's "Tell me about you" recording (ElevenLabs Scribe). */
export async function POST(req: Request) {
  const { error } = await requireUser();
  if (error) return error;
  const form = await req.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return Response.json({ error: "No audio" }, { status: 400 });
  }
  try {
    const result = await elevenlabs().speechToText.convert({
      modelId: "scribe_v2",
      file: audio,
      tagAudioEvents: false,
    });
    const text = "text" in result ? result.text : "";
    return Response.json({ text });
  } catch (e) {
    const err = e as { statusCode?: number; body?: { detail?: { code?: string; status?: string } } };
    console.error("[transcribe] ElevenLabs speech-to-text failed", err.statusCode, err.body ?? e);
    const code = err.body?.detail?.code ?? err.body?.detail?.status;
    const reason =
      code === "quota_exceeded"
        ? "the ElevenLabs key has used up its credit limit"
        : code === "missing_permissions" || code === "unauthorized"
          ? "the ElevenLabs key lacks Speech to Text access"
          : null;
    return Response.json(
      {
        error: reason
          ? `Transcription isn't available right now (${reason}). You can type your answer instead.`
          : "Transcription failed. Please try again, or type your answer instead.",
      },
      { status: 502 },
    );
  }
}
