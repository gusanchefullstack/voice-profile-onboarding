import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

let client: Anthropic | null = null;
const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

/**
 * One structured-output call. Server-side fallbacks are on: if the primary model
 * declines on a safety classifier, the API re-runs the request on a fallback model.
 */
export async function structured<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  effort?: "low" | "medium" | "high";
}): Promise<z.infer<S>> {
  client ??= new Anthropic();
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
  });
  if (response.stop_reason === "refusal") {
    throw new Error(`Claude declined: ${response.stop_details?.explanation ?? "no details"}`);
  }
  if (response.stop_reason === "max_tokens" || response.parsed_output == null) {
    throw new Error(`Claude returned no parseable output (stop_reason=${response.stop_reason})`);
  }
  return response.parsed_output as z.infer<S>;
}
