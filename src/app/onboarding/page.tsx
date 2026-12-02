import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { FormOnboarding } from "@/components/form-onboarding";
import { VoiceOnboarding } from "@/components/voice-onboarding";

/** Stable 50/50 split by user id, unless ?variant=form|voice forces one. */
function assignVariant(userId: string): "form" | "voice" {
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 2 === 0 ? "form" : "voice";
}

async function OnboardingContent({ searchParams }: { searchParams: Promise<{ variant?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/");
  const [existing] = await db.select({ userId: schema.profile.userId }).from(schema.profile).where(eq(schema.profile.userId, session.user.id));
  if (existing) redirect("/providers");

  const { variant: forced } = await searchParams;
  const variant = forced === "form" || forced === "voice" ? forced : assignVariant(session.user.id);
  const name = session.user.displayUsername ?? session.user.name;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-wide text-zinc-500">Step 2 of 3 · variant: {variant}</p>
        <h1 className="text-2xl font-semibold">Tell us about you</h1>
      </header>
      {variant === "voice" ? <VoiceOnboarding userName={name} /> : <FormOnboarding />}
    </div>
  );
}

export default function Onboarding(props: { searchParams: Promise<{ variant?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <OnboardingContent {...props} />
    </Suspense>
  );
}
