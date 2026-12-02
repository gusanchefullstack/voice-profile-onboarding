"use client";

import { useState } from "react";

const SERVICE_ICON: Record<string, string> = {
  water: "💧",
  energy: "⚡",
  natural_gas: "🔥",
  internet: "🌐",
  mobile: "📱",
  care_network: "🏥",
  health_insurer: "🩺",
  public_program: "🏛️",
  public_health: "🏛️",
};

function domainOf(website: string | null) {
  if (!website) return null;
  try {
    return new URL(website.startsWith("http") ? website : `https://${website}`).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Provider logo from its website; falls back to a service icon or the provider's initials. */
export function ProviderLogo({ name, website, serviceType }: { name: string; website: string | null; serviceType?: string | null }) {
  const domain = domainOf(website);
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

  if (domain && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote logos of unknown size, served by our own /api/logo
      <img
        src={`/api/logo?domain=${encodeURIComponent(domain)}`}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-10 w-10 shrink-0 rounded-lg border border-zinc-200 bg-white object-contain p-1"
      />
    );
  }
  return (
    <div aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-sm font-semibold text-zinc-600">
      {(serviceType && SERVICE_ICON[serviceType]) || initials || "?"}
    </div>
  );
}
