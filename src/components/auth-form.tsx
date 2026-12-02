"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    try {
      if (mode === "signup") {
        const email = String(f.get("email"));
        const username = String(f.get("username"));
        const { error } = await authClient.signUp.email({
          email,
          password,
          username,
          name: username,
          callbackURL: "/onboarding",
        });
        if (error) throw new Error(error.message);
        router.push(`/check-email?email=${encodeURIComponent(email)}`);
      } else {
        const id = String(f.get("identifier"));
        const { error } = id.includes("@")
          ? await authClient.signIn.email({ email: id, password, callbackURL: "/onboarding" })
          : await authClient.signIn.username({ username: id, password });
        if (error) {
          if (error.status === 403) throw new Error("Please verify your email first. Check your inbox.");
          throw new Error(error.message);
        }
        router.push("/onboarding");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="card space-y-4">
      <div className="flex gap-2">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={mode === m ? "btn" : "btn-secondary"}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="space-y-3">
        {mode === "signup" ? (
          <>
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input className="input" id="username" name="username" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_.]+" autoComplete="username" />
            </div>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input className="input" id="email" name="email" type="email" required autoComplete="email" />
            </div>
          </>
        ) : (
          <div>
            <label className="label" htmlFor="identifier">Email or username</label>
            <input className="input" id="identifier" name="identifier" required autoComplete="username" />
          </div>
        )}
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input
            className="input"
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn w-full" disabled={pending}>
          {pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
