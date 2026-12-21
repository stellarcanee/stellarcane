import React, { useMemo } from "react";
import { AbsoluteFill, random, useCurrentFrame } from "remotion";

/** Deterministic star background, used behind titles and when an image is missing. */
export const Starfield: React.FC<{ seed?: string; count?: number }> = ({ seed = "stars", count = 220 }) => {
  const frame = useCurrentFrame();
  const stars = useMemo(
    () =>
      new Array(count).fill(0).map((_, i) => ({
        x: random(`${seed}-x-${i}`) * 100,
        y: random(`${seed}-y-${i}`) * 100,
        r: 0.6 + random(`${seed}-r-${i}`) * 1.8,
        phase: random(`${seed}-p-${i}`) * Math.PI * 2,
      })),
    [seed, count],
  );
  return (
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, #0d1633 0%, #04060f 70%)" }}>
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        {stars.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r * 0.08}
            fill="#ffffff"
            opacity={0.35 + 0.45 * (0.5 + 0.5 * Math.sin(frame / 25 + s.phase))}
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
