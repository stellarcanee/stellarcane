import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import type { Graphic } from "../types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const RED = "#ff5a3c";
const GOLD = "#ffd36b";
const font = { fontFamily: "Inter, Arial, sans-serif", fontWeight: 700 } as const;

/** Animated chart under the number of a fact scene. Everything is drawn in one SVG that fits both formats. */
export const GraphicView: React.FC<{ g: Graphic; vertical: boolean; dur: number }> = ({ g, vertical, dur }) => {
  const frame = useCurrentFrame();
  const W = vertical ? 920 : 1400;
  const H = vertical ? 420 : 340;
  const t = interpolate(frame, [14, Math.min(dur * 0.65, 85)], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const fs = vertical ? 38 : 34;
  let body: React.ReactNode = null;

  if (g.kind === "tally" || g.kind === "dots") {
    const cols = g.kind === "tally" ? g.total : vertical ? 20 : 25;
    const rows = Math.ceil(g.total / cols);
    const step = Math.min(W / cols, H / rows);
    const x0 = (W - step * cols) / 2 + step / 2;
    const y0 = (H - step * rows) / 2 + step / 2;
    body = Array.from({ length: g.total }, (_, i) => {
      const on = i < g.on;
      const a = interpolate(t * g.total, [i, i + 1], [0, 1], clamp);
      const r = step * (g.kind === "tally" ? (on ? 0.2 : 0.43) : 0.32);
      const x = x0 + (i % cols) * step;
      const y = y0 + Math.floor(i / cols) * step;
      return (
        <g key={i} opacity={a}>
          <circle cx={x} cy={y} r={r * 1.35} fill={on ? RED : GOLD} opacity={0.18} />
          <circle cx={x} cy={y} r={r * (0.6 + 0.4 * a)} fill={on ? RED : g.kind === "tally" ? "#f3efff" : "#3a4775"} />
        </g>
      );
    });
  } else if (g.kind === "timeline") {
    const y = H * 0.55;
    const x = (v: number) => 60 + v * (W - 120);
    const end = (g.fill ?? 1) * t;
    body = (
      <>
        <line x1={x(0)} x2={x(1)} y1={y} y2={y} stroke="#2b3866" strokeWidth="14" strokeLinecap="round" />
        <line x1={x(0)} x2={x(Math.max(0.001, end))} y1={y} y2={y} stroke={GOLD} strokeWidth="14" strokeLinecap="round" />
        {g.marks.map((m, i) => {
          const a = interpolate(t, [m.at * 0.7, m.at * 0.7 + 0.25], [0, 1], clamp);
          const up = i % 2 === 0;
          return (
            <g key={i} opacity={a}>
              <circle cx={x(m.at)} cy={y} r={20} fill="white" stroke={RED} strokeWidth="8" />
              <text {...font} x={x(m.at)} y={up ? y - 48 : y + 76} fontSize={fs} fill="white" textAnchor={m.at < 0.12 ? "start" : m.at > 0.88 ? "end" : "middle"} dx={m.at < 0.12 ? -20 : m.at > 0.88 ? 20 : 0}>
                {m.label}
              </text>
            </g>
          );
        })}
        <text {...font} x={x(1)} y={y + 76} textAnchor="end" fontSize={fs - 4} fill="#9fb4ff">{g.end}</text>
      </>
    );
  } else if (g.kind === "balance") {
    const a = g.tilt * interpolate(t, [0, 0.5, 0.75, 1], [0, 1.5, 0.8, 1], clamp);
    const L = W * 0.3;
    const cx = W / 2;
    const cy = 40;
    const pan = (s: number) => ({ x: cx + s * L * Math.cos((a * Math.PI) / 180), y: cy + s * L * Math.sin((a * Math.PI) / 180) });
    const p1 = pan(-1);
    const p2 = pan(1);
    body = (
      <>
        <path d={`M${cx} ${cy} L${cx - 12} ${H - 10} L${cx + 12} ${H - 10} Z`} fill="#5a6aa8" />
        <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#c9d4ff" strokeWidth="12" strokeLinecap="round" />
        {[{ p: p1, r: 34, c: GOLD, l: g.left }, { p: p2, r: 78, c: "#ff8a3d", l: g.right }].map(({ p, r, c, l }) => (
          <g key={l}>
            <path d={`M${p.x} ${p.y} L${p.x - 100} ${p.y + 180} L${p.x + 100} ${p.y + 180} Z`} fill="none" stroke="#7f8fcc" strokeWidth="4" />
            <circle cx={p.x} cy={p.y + 176 - r} r={r} fill={c} />
            <line x1={p.x - 112} x2={p.x + 112} y1={p.y + 180} y2={p.y + 180} stroke="#c9d4ff" strokeWidth="10" strokeLinecap="round" />
            <text {...font} x={p.x} y={p.y + 234} fontSize={fs} fill="white" textAnchor="middle">{l}</text>
          </g>
        ))}
      </>
    );
  } else if (g.kind === "bars") {
    const max = Math.max(...g.items.map((i) => i.value));
    const h = Math.min(90, (H - 20) / g.items.length - 24);
    const lab = vertical ? 230 : 300;
    body = g.items.map((it, i) => {
      const y = 20 + i * (h + 34);
      const w = Math.max(12, (W - lab - (g.unit ? 330 : 130)) * (it.value / max) * t);
      return (
        <g key={it.label}>
          <text {...font} x={lab - 24} y={y + h / 2 + 13} textAnchor="end" fontSize={fs} fill="white">{it.label}</text>
          <rect x={lab} y={y} width={w} height={h} rx="12" fill={i ? "#cfe0ff" : GOLD} />
          <text {...font} x={lab + w + 20} y={y + h / 2 + 13} fontSize={fs} fill="white" opacity={t}>{it.value}{g.unit ?? "×"}</text>
        </g>
      );
    });
  } else if (g.kind === "travel") {
    const y = H * 0.45;
    const x1 = 110;
    const x2 = W - 90;
    const px = x1 + (x2 - x1 - 80) * interpolate(frame, [14, dur * 0.85], [0, 1], clamp);
    body = (
      <>
        <defs>
          <linearGradient id="ray" x1="0" x2="1"><stop offset="0" stopColor="#ff6a3a" stopOpacity="0" /><stop offset="1" stopColor="#ffe2b0" /></linearGradient>
        </defs>
        <line x1={x1} x2={x2} y1={y} y2={y} stroke="#2b3866" strokeWidth="4" strokeDasharray="4 18" />
        <circle cx={x1} cy={y} r="100" fill="#ff6a3a" opacity="0.2" /><circle cx={x1} cy={y} r="72" fill="#ff6a3a" />
        <rect x={Math.max(x1 + 60, px - 260)} y={y - 5} width={Math.min(260, Math.max(1, px - x1 - 60))} height="10" fill="url(#ray)" />
        <circle cx={Math.max(px, x1 + 60)} cy={y} r="13" fill="#fff3d6" />
        <circle cx={x2} cy={y} r="24" fill="#5b9bff" />
        <text {...font} x={x1 - 70} y={y + 150} fontSize={fs} fill="white">{g.from}</text>
        <text {...font} x={x2 + 30} y={y + 150} textAnchor="end" fontSize={fs} fill="white">{g.to}</text>
      </>
    );
  } else if (g.kind === "sizes") {
    const step = W / g.items.length;
    body = g.items.map((it, i) => {
      const a = interpolate(t, [i / g.items.length, (i + 0.8) / g.items.length], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.5)) });
      const r = Math.min(it.r, step * 0.44, H * 0.4) * a;
      const x = step * (i + 0.5);
      return (
        <g key={i}>
          <circle cx={x} cy={H * 0.42} r={Math.max(0, r * 1.2)} fill={it.color} opacity="0.2" />
          <circle cx={x} cy={H * 0.42} r={Math.max(0, r)} fill={it.color} />
          <text {...font} x={x} y={H - 12} textAnchor="middle" fontSize={fs - 2} fill="white" opacity={a}>{it.label}</text>
          {i ? <path d={`M${step * i - 22} ${H * 0.42 - 16} l22 16 l-22 16`} fill="none" stroke="#7f8fcc" strokeWidth="6" opacity={a} /> : null}
        </g>
      );
    });
  }
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ marginTop: vertical ? 50 : 34, overflow: "visible" }}>
      {body}
    </svg>
  );
};
