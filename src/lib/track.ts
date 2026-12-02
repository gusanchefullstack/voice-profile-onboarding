"use client";

export function track(type: string, payload?: Record<string, unknown>, variant?: "form" | "voice") {
  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, payload, variant }),
    keepalive: true,
  });
}
