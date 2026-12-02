"use client";

import { useConversationControls } from "@elevenlabs/react";
import { useEffect, useRef } from "react";

const COLORS = {
  agent: { core: [139, 92, 246], glow: [196, 181, 253] }, // violet: the guide is speaking
  user: { core: [16, 185, 129], glow: [110, 231, 183] }, // green: the user is speaking
  idle: { core: [161, 161, 170], glow: [212, 212, 216] },
};

/**
 * A sphere whose surface ripples with the live audio: the guide's output while it speaks,
 * the microphone while it listens. Must be rendered inside a ConversationProvider.
 */
export function VoiceSphere({ connected, mode }: { connected: boolean; mode: "speaking" | "listening" }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { getInputByteFrequencyData, getOutputByteFrequencyData } = useConversationControls();
  const state = useRef({ connected, mode });
  useEffect(() => {
    state.current = { connected, mode };
  }, [connected, mode]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = window.devicePixelRatio || 1;
    const size = el.clientWidth;
    el.width = size * dpr;
    el.height = size * dpr;
    ctx.scale(dpr, dpr);

    const POINTS = 96;
    const smooth = new Float32Array(POINTS); // eased per-point amplitudes
    let level = 0; // eased overall loudness
    let frame = 0;
    let raf = 0;

    const read = (): Uint8Array | null => {
      const { connected, mode } = state.current;
      if (!connected) return null;
      try {
        return mode === "speaking" ? getOutputByteFrequencyData() : getInputByteFrequencyData();
      } catch {
        return null; // audio graph not ready yet
      }
    };

    const draw = () => {
      frame++;
      const { connected, mode } = state.current;
      const data = read();
      const palette = !connected ? COLORS.idle : mode === "speaking" ? COLORS.agent : COLORS.user;

      // Map frequency bins onto points around the circle, mirrored so the shape is symmetric.
      let sum = 0;
      for (let i = 0; i < POINTS; i++) {
        const half = i < POINTS / 2 ? i : POINTS - 1 - i;
        const v = data && data.length ? data[Math.floor((half / (POINTS / 2)) * data.length * 0.7)] / 255 : 0;
        smooth[i] += (v - smooth[i]) * 0.25;
        sum += smooth[i];
      }
      level += (sum / POINTS - level) * 0.15;

      const c = size / 2;
      const breathe = reduceMotion ? 0 : Math.sin(frame / 40) * 0.015;
      const base = size * (0.26 + breathe + level * 0.06);
      ctx.clearRect(0, 0, size, size);

      // Outer glow
      const [gr, gg, gb] = palette.glow;
      const glow = ctx.createRadialGradient(c, c, base * 0.6, c, c, base * 1.9);
      glow.addColorStop(0, `rgba(${gr},${gg},${gb},${0.35 + level * 0.5})`);
      glow.addColorStop(1, `rgba(${gr},${gg},${gb},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      // Ripple rings: rotated, scaled copies of the waveform give the shape depth.
      const [r, g, b] = palette.core;
      for (let ring = 2; ring >= 0; ring--) {
        const scale = 1 + ring * 0.12;
        const rot = reduceMotion ? 0 : (frame / 220) * (ring % 2 ? -1 : 1) + ring;
        ctx.beginPath();
        for (let i = 0; i <= POINTS; i++) {
          const k = i % POINTS;
          const a = (k / POINTS) * Math.PI * 2 + rot;
          const rad = base * scale + smooth[k] * size * 0.12 * (1 - ring * 0.25);
          const x = c + Math.cos(a) * rad;
          const y = c + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${r},${g},${b},${0.25 + 0.25 * (2 - ring)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // The sphere itself: an off-center highlight makes the disc read as a ball.
      const sphere = ctx.createRadialGradient(c - base * 0.35, c - base * 0.4, base * 0.1, c, c, base);
      sphere.addColorStop(0, `rgba(255,255,255,0.95)`);
      sphere.addColorStop(0.35, `rgba(${gr},${gg},${gb},0.95)`);
      sphere.addColorStop(1, `rgba(${r},${g},${b},1)`);
      ctx.beginPath();
      ctx.arc(c, c, base * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = sphere;
      ctx.fill();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [getInputByteFrequencyData, getOutputByteFrequencyData]);

  const label = !connected ? "Voice guide not connected" : mode === "speaking" ? "Guide is speaking" : "Listening to you";
  return <canvas ref={canvas} role="img" aria-label={label} className="mx-auto block h-48 w-48" />;
}
