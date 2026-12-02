import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { ProviderPicker } from "@/components/provider-picker";

async function ProvidersContent() {
  const session = await getSession();
  if (!session) redirect("/");
  const [p] = await db.select().from(schema.profile).where(eq(schema.profile.userId, session.user.id));
  if (!p) redirect("/onboarding");
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-wide text-zinc-500">Step 3 of 3</p>
        <h1 className="text-2xl font-semibold">Places and providers for you</h1>
        {p.extracted?.summary && <p className="mt-2 text-sm text-zinc-600">{p.extracted.summary}</p>}
      </header>
      <ProviderPicker />
    </div>
  );
}

export default function Providers() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <ProvidersContent />
    </Suspense>
  );
}
