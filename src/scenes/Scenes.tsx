import { GraphicView } from "./Graphic";
import React from "react";
import { AbsoluteFill, Easing, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from "remotion";
import type { AssetEntry, ClipScene, FactScene, ImageScene, OutroScene, TitleScene } from "../types";
import { Starfield } from "./Starfield";

const FONT = "'Inter', 'Helvetica Neue', Arial, sans-serif";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * `dur` = the scene's own length in frames. Its Sequence runs 12 frames longer so the next scene
 * can crossfade in on top of it.
 * Background: fades in over the previous scene during the first 12 frames.
 * Text: appears after that and leaves before the scene ends, so two texts never overlap.
 */
const useFades = (dur: number) => {
  const frame = useCurrentFrame();
  const bg = interpolate(frame, [0, 12], [0, 1], clamp);
  const text = interpolate(frame, [12, 22], [0, 1], clamp) * interpolate(frame, [dur - 8, dur], [1, 0], clamp);
  return { bg, text, frame };
};

/** Slow zoom + drift over a NASA still ("Ken Burns"). Falls back to stars if no asset. */
const KenBurns: React.FC<{ asset?: AssetEntry; episode: string; seed: string; dim?: number; dur: number }> = ({
  asset,
  episode,
  seed,
  dim = 0.35,
  dur,
}) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [0, dur + 12], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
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
        style={{
          background: `linear-gradient(180deg, rgba(4,6,15,${dim * 0.6}) 0%, rgba(4,6,15,${dim}) 60%, rgba(4,6,15,0.85) 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};

const Credit: React.FC<{ asset?: AssetEntry; opacity: number }> = ({ asset, opacity }) =>
  asset ? (
    <div
      style={{
        position: "absolute",
        right: 28,
        bottom: 18,
        fontFamily: FONT,
        fontSize: 18,
        color: "rgba(255,255,255,0.55)",
        opacity,
      }}
    >
      {asset.credit}
    </div>
  ) : null;

export const TitleView: React.FC<{ scene: TitleScene; vertical: boolean; dur: number }> = ({ scene, vertical, dur }) => {
  const { bg, text, frame } = useFades(dur);
  const scale = interpolate(frame, [12, 52], [0.94, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ opacity: bg }}>
      <Starfield seed={scene.id} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: vertical ? 80 : 160, opacity: text }}>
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
  const { bg, text } = useFades(dur);
  return (
    <AbsoluteFill style={{ opacity: bg }}>
      <KenBurns asset={asset} episode={episode} seed={scene.id} dur={dur} />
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
            opacity: text,
          }}
        >
          {scene.caption}
        </div>
      ) : null}
      <Credit asset={asset} opacity={text} />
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
  const { bg, text, frame } = useFades(dur);
  const pop = interpolate(frame, [12, 30], [0.6, 1], { ...clamp, easing: Easing.out(Easing.back(1.6)) });
  // Long values ("1.3 million") shrink so they stay on one line.
  const fit = vertical ? 6 : 9;
  const size = Math.round((vertical ? 220 : scene.graphic ? 150 : 200) * Math.min(1, fit / Math.max(fit, scene.value.length)));
  return (
    <AbsoluteFill style={{ opacity: bg }}>
      <KenBurns asset={asset} episode={episode} seed={scene.id} dim={0.6} dur={dur} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 80, opacity: text }}>
        <div
          style={{
            fontFamily: FONT,
            fontWeight: 900,
            fontSize: size,
            whiteSpace: "nowrap",
            color: "#ffd36b",
            transform: `scale(${pop})`,
          }}
        >
          {scene.value}
        </div>
        <div style={{ fontFamily: FONT, fontWeight: 600, fontSize: vertical ? 56 : scene.graphic ? 42 : 52, color: "#fff", textAlign: "center", marginTop: 12 }}>
          {scene.label}
        </div>
        {scene.graphic ? <GraphicView g={scene.graphic} vertical={vertical} dur={dur} /> : null}
      </AbsoluteFill>
      <Credit asset={asset} opacity={text} />
    </AbsoluteFill>
  );
};

export const OutroView: React.FC<{ scene: OutroScene; vertical: boolean; dur: number }> = ({ scene, vertical, dur }) => {
  const { bg, text } = useFades(dur);
  return (
    <AbsoluteFill style={{ opacity: bg }}>
      <Starfield seed={scene.id} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 120, opacity: text }}>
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

/** Real footage (or the fallback photo) that fills the screen and moves gently. */
export const ClipView: React.FC<{ scene: ClipScene; asset?: AssetEntry; episode: string; vertical: boolean; dur: number }> = ({ scene, asset, episode, vertical, dur }) => {
  const { bg, frame } = useFades(dur);
  const p = interpolate(frame, [0, dur + 12], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ opacity: bg, backgroundColor: "#04060f", overflow: "hidden" }}>
      {asset?.video ? (
        <OffthreadVideo muted src={staticFile(`episodes/${episode}/${asset.file}`)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.02 + 0.06 * p})` }} />
      ) : (
        <KenBurns asset={asset} episode={episode} seed={scene.id} dim={0.1} dur={dur} />
      )}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)" }} />
      {asset ? <div style={{ position: "absolute", left: vertical ? 60 : 48, bottom: vertical ? 340 : 28, fontFamily: FONT, fontSize: vertical ? 22 : 18, color: "rgba(255,255,255,0.7)", textShadow: "0 1px 4px #000" }}>{asset.credit}</div> : null}
    </AbsoluteFill>
  );
};
