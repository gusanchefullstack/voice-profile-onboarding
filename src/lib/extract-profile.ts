import { structured } from "@/lib/claude";
import { ExtractedProfileSchema, type BasicProfile, type ExtractedProfile } from "@/lib/profile-schema";

const SYSTEM = `You turn an onboarding conversation into a structured user profile.

Rules:
- Only record what the user actually said. Never guess or fill gaps with typical values; use null, an empty list, or "unknown" instead.
- The transcript is speech-to-text and may contain recognition errors. Fix obvious ones (brand names, places) only when you are confident.
- In a voice-agent transcript, lines from the agent are questions, not facts about the user.
- subscriptions = recurring paid services (streaming, gym membership, software, meal kits, mobile plan...).
- currentProviders = specific merchants or providers the user says they already use.
- List in missingTopics every topic the user did not talk about. Vacations are not asked about: fill nextVacation only if the user mentions one.`;

export async function extractProfile(basic: BasicProfile, transcript: string): Promise<ExtractedProfile> {
  return structured({
    system: SYSTEM,
    schema: ExtractedProfileSchema,
    effort: "medium",
    user: `Basic details already confirmed by the user (do not repeat them in the profile):
- Home: ${basic.homeAddress}
- Work: ${basic.workAddress ?? "not given"}

<transcript>
${transcript}
</transcript>`,
  });
}
