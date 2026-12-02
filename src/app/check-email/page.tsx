import { Suspense } from "react";
async function CheckEmailContent({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <div className="card space-y-2">
      <h1 className="text-xl font-semibold">Check your email</h1>
      <p className="text-sm text-zinc-600">
        We sent a verification link to <strong>{email ?? "your email"}</strong>. Open it to continue to your profile.
      </p>
      <p className="text-xs text-zinc-500">Running locally without Resend? The link is printed in the server console.</p>
    </div>
  );
}

export default function CheckEmail(props: { searchParams: Promise<{ email?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <CheckEmailContent {...props} />
    </Suspense>
  );
}
