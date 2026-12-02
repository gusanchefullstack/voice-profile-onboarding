import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";

async function HomeContent() {
  const session = await getSession();
  if (session) redirect("/onboarding");
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Welcome</h1>
        <p className="text-sm text-zinc-600">Sign in, or create an account to set up your profile.</p>
      </header>
      <AuthForm />
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <HomeContent />
    </Suspense>
  );
}
