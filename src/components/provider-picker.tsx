"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ProviderLogo } from "@/components/provider-logo";
import { priorityOf, SERVICE_LABEL, type Suggestion } from "@/lib/provider-types";

const GROUPS: { title: string; match: (p: number) => boolean }[] = [
  { title: "Your home", match: (p) => p === 0 },
  { title: "Utilities", match: (p) => p >= 1 && p < 2 },
  { title: "Healthcare", match: (p) => p >= 2 && p < 3 },
  { title: "Supermarkets & groceries", match: (p) => p === 3 },
  { title: "Restaurants", match: (p) => p === 4 },
  { title: "Entertainment", match: (p) => p === 5 },
  { title: "More for you", match: (p) => p >= 6 },
];

function miles(m: number) {
  return `${(m / 1609.34).toFixed(1)} mi`;
}

export function ProviderPicker() {
  const router = useRouter();
  const [runId, setRunId] = useState<string | null>(null);
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/providers/suggest", { method: "POST" });
      const data = (await res.json()) as { runId?: string; suggestions?: Suggestion[]; error?: string };
      if (cancelled) return;
      if (!res.ok || !data.runId) return setError(data.error ?? "Could not load suggestions");
      setRunId(data.runId);
      setItems(data.suggestions ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function confirm() {
    if (!runId) return;
    setSaving(true);
    const res = await fetch("/api/providers/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ runId, candidateIds: [...selected] }),
    });
    if (!res.ok) {
      setError("Could not save your choices");
      setSaving(false);
      return;
    }
    router.push("/done");
  }

  if (error) return <p className="error">{error}</p>;
  if (!items)
    return (
      <div className="card text-sm text-zinc-600">
        <p className="animate-pulse">Looking for places near your home and work that fit your profile…</p>
      </div>
    );
  if (items.length === 0)
    return (
      <div className="card space-y-3 text-sm">
        <p>We couldn&apos;t find good suggestions. You can add providers later.</p>
        <button className="btn" onClick={() => router.push("/done")}>Continue</button>
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">Select the ones you use or want to add. Nothing is added until you confirm.</p>
      {GROUPS.map((group) => {
        const groupItems = items.filter((s) => group.match(priorityOf(s)));
        if (!groupItems.length) return null;
        return (
          <section key={group.title} className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{group.title}</h2>
            <ul className="space-y-2">
              {groupItems.map((s) => (
                <li key={s.candidateId}>
                  <label className={`card flex cursor-pointer items-start gap-3 p-4 ${selected.has(s.candidateId) ? "border-zinc-900" : ""}`}>
                    <input type="checkbox" className="mt-3" checked={selected.has(s.candidateId)} onChange={() => toggle(s.candidateId)} />
                    <ProviderLogo name={s.name} website={s.website} serviceType={s.serviceType} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{s.name}</span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-600">
                          {s.serviceType ? SERVICE_LABEL[s.serviceType] : s.category}
                        </span>
                        {!s.verified && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">unverified</span>}
                      </div>
                      <p className="text-sm text-zinc-700">{s.reason}</p>
                      <p className="text-xs text-zinc-500">
                        {[s.address, s.phone, s.distanceMeters != null ? `${miles(s.distanceMeters)} from ${s.anchor}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <button className="btn w-full" onClick={confirm} disabled={saving}>
        {saving ? "Saving…" : selected.size ? `Add ${selected.size} provider${selected.size > 1 ? "s" : ""}` : "Skip for now"}
      </button>
    </div>
  );
}
