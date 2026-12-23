import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import type { SkyScene } from "../types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** What a person sees: a night sky over hills, and a circle that looks for one star. */
export const SkyView: React.FC<{ scene: SkyScene; vertical: boolean; dur: number }> = ({ scene, vertical, dur }) => {
  const frame = useCurrentFrame();
  const W = vertical ? 1080 : 1920;
  const H = vertical ? 1920 : 1080;
  const { found, label, color = "#ff8a4a" } = scene.target;
  const tx = W * (vertical ? 0.56 : 0.64);
  const ty = H * (vertical ? 0.36 : 0.36);
  const k = interpolate(frame, [dur * 0.05, dur * 0.5], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cx = interpolate(k, [0, 0.45, 1], [W * 0.2, W * 0.42, tx]);
  const cy = interpolate(k, [0, 0.45, 1], [H * 0.3, H * 0.52, ty]);
  const seen = interpolate(frame, [dur * 0.5, dur * 0.6], [0, 1], clamp);
  const R = vertical ? 120 : 105;
  const hill = (base: number, amp: number, seed: string) => {
    let d = `M0 ${H}`;
    for (let i = 0; i <= 40; i++) d += ` L${(i / 40) * W} ${H * base - amp * (Math.sin(i * 0.33 + random(seed) * 9) + 0.5 * Math.sin(i * 0.81 + random(seed + "b") * 9))}`;
    return d + ` L${W} ${H} Z`;
  };
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#050a1c" />
            <stop offset="0.6" stopColor="#0e1c40" />
            <stop offset="0.85" stopColor="#2a3d66" />
          </linearGradient>
          <radialGradient id="star">
            <stop offset="0" stopColor="white" />
            <stop offset="0.25" stopColor={color} />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#sky)" />
        <g transform={`translate(${W / 2} ${H * 1.1}) rotate(${interpolate(frame, [0, dur], [-0.8, 0.8])}) translate(${-W / 2} ${-H * 1.1})`}>
          {Array.from({ length: 420 }, (_, i) => {
            const x = random(`x${i}`) * W * 1.2 - W * 0.1;
            const y = random(`y${i}`) * H * 0.85;
            const near = Math.hypot(x - tx, y - ty) < R * 0.8;
            if (near) return null;
            const m = Math.pow(random(`m${i}`), 4);
            return <circle key={i} cx={x} cy={y} r={0.9 + m * 3.4} fill={random(`c${i}`) > 0.8 ? "#ffd9b0" : "#e6eeff"} opacity={(0.35 + 0.65 * m) * (0.8 + 0.2 * Math.sin(frame / 9 + i))} />;
          })}
        </g>
        {found ? <circle cx={tx} cy={ty} r={34 + 4 * Math.sin(frame / 6)} fill="url(#star)" /> : null}
        <path d={hill(0.84, H * 0.03, "a")} fill="#0a1226" />
        <path d={hill(0.91, H * 0.022, "c")} fill="#03060e" />
        <g transform={`translate(${W * 0.24} ${H * 0.865}) scale(${vertical ? 1.5 : 1.25})`} fill="#03060e">
          <circle cx="0" cy="-74" r="11" />
          <path d="M-13 -60 Q0 -68 13 -60 L16 -22 L10 14 L2 14 L0 -14 L-3 14 L-11 14 L-16 -22 Z" />
          <path d="M10 -56 L34 -78 L38 -73 L15 -46 Z" />
        </g>
        <g opacity={interpolate(frame, [4, 14], [0, 1], clamp)}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={seen > 0 && !found ? "#ff4b4b" : "#ffd36b"} strokeWidth="5" strokeDasharray={seen > 0 ? undefined : "16 12"} />
          <text x={cx} y={cy + R + 62} textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize={vertical ? 46 : 42} fill="white" opacity={seen}>
            {label}
          </text>
        </g>
      </svg>
    </AbsoluteFill>
  );
};
