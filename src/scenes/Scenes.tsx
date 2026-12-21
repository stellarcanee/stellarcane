import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import type { AssetEntry, FactScene, ImageScene, OutroScene, TitleScene } from "../types";
import { Starfield } from "./Starfield";

const FONT = "'Inter', 'Helvetica Neue', Arial, sans-serif";

const useFade = (durationInFrames: number) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [0, 12, durationInFrames - 12, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
};

/** Slow zoom + drift over a NASA still ("Ken Burns"). Falls back to stars if no asset. */
const KenBurns: React.FC<{ asset?: AssetEntry; episode: string; seed: string; dim?: number; durationInFrames: number }> = ({
  asset,
  episode,
  seed,
  dim = 0.35,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [0, durationInFrames], [0, 1], { easing: Easing.inOut(Easing.quad) });
  const dir = seed.length % 2 === 0 ? 1 : -1;
  if (!asset) return <Starfield seed={seed} />;
  return (
    <AbsoluteFill style={{ backgroundColor: "#04060f", overflow: "hidden" }}>
      <Img
        src={staticFile(`episodes/${episode}/${asset.file}`)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${1.05 + 0.1 * p}) translateX(${dir * (p - 0.5) * 3}%)`,
        }}
      />
      <AbsoluteFill
        style={{ background: `linear-gradient(180deg, rgba(4,6,15,${dim * 0.6}) 0%, rgba(4,6,15,${dim}) 60%, rgba(4,6,15,0.85) 100%)` }}
      />
    </AbsoluteFill>
  );
};

const Credit: React.FC<{ asset?: AssetEntry }> = ({ asset }) =>
  asset ? (
    <div style={{ position: "absolute", right: 28, bottom: 18, fontFamily: FONT, fontSize: 18, color: "rgba(255,255,255,0.55)" }}>
      {asset.credit}
    </div>
  ) : null;

export const TitleView: React.FC<{ scene: TitleScene; vertical: boolean; dur: number }> = ({ scene, vertical, dur }) => {
  const frame = useCurrentFrame();
  const opacity = useFade(dur);
  const scale = interpolate(frame, [0, 40], [0.94, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill>
      <Starfield seed={scene.id} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: vertical ? 80 : 160, opacity }}>
        <div
          style={{
            fontFamily: FONT,
            fontWeight: 800,
            fontSize: vertical ? 96 : 104,
            lineHeight: 1.05,
            color: "#fff",
            textAlign: "center",
            transform: `scale(${scale})`,
          }}
        >
          {scene.text}
        </div>
        {scene.subtitle ? (
          <div style={{ fontFamily: FONT, fontSize: vertical ? 44 : 40, color: "#9fb4ff", marginTop: 28, textAlign: "center" }}>
            {scene.subtitle}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const ImageView: React.FC<{ scene: ImageScene; asset?: AssetEntry; episode: string; vertical: boolean; dur: number }> = ({
  scene,
  asset,
  episode,
  vertical,
  dur,
}) => {
  const opacity = useFade(dur);
  return (
    <AbsoluteFill style={{ opacity }}>
      <KenBurns asset={asset} episode={episode} seed={scene.id} durationInFrames={dur} />
      {scene.caption ? (
        <div
          style={{
            position: "absolute",
            left: vertical ? 60 : 96,
            right: vertical ? 60 : 96,
            top: vertical ? 220 : undefined,
            bottom: vertical ? undefined : 150,
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: vertical ? 64 : 56,
            color: "#fff",
            textShadow: "0 4px 24px rgba(0,0,0,0.6)",
          }}
        >
          {scene.caption}
        </div>
      ) : null}
      <Credit asset={asset} />
    </AbsoluteFill>
  );
};

export const FactView: React.FC<{ scene: FactScene; asset?: AssetEntry; episode: string; vertical: boolean; dur: number }> = ({
  scene,
  asset,
  episode,
  vertical,
  dur,
}) => {
  const frame = useCurrentFrame();
  const opacity = useFade(dur);
  const pop = interpolate(frame, [0, 18], [0.6, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.6)) });
  return (
    <AbsoluteFill style={{ opacity }}>
      <KenBurns asset={asset} episode={episode} seed={scene.id} dim={0.6} durationInFrames={dur} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 80 }}>
        <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: vertical ? 220 : 200, color: "#ffd36b", transform: `scale(${pop})` }}>
          {scene.value}
        </div>
        <div style={{ fontFamily: FONT, fontWeight: 600, fontSize: vertical ? 56 : 52, color: "#fff", textAlign: "center", marginTop: 12 }}>
          {scene.label}
        </div>
      </AbsoluteFill>
      <Credit asset={asset} />
    </AbsoluteFill>
  );
};

export const OutroView: React.FC<{ scene: OutroScene; vertical: boolean; dur: number }> = ({ scene, vertical, dur }) => {
  const opacity = useFade(dur);
  return (
    <AbsoluteFill>
      <Starfield seed={scene.id} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 120, opacity }}>
        <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: vertical ? 80 : 72, color: "#fff", textAlign: "center" }}>{scene.text}</div>
        {scene.next ? (
          <div style={{ fontFamily: FONT, fontSize: vertical ? 48 : 40, color: "#9fb4ff", marginTop: 30, textAlign: "center" }}>
            Next: {scene.next}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
