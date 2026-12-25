import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Scene3DView } from "./three/Scene3D";
import { SkyView } from "./scenes/SkyView";
import { layout, shortsOf } from "./load";
import { ClipView, FactView, ImageView, OutroView, TitleView } from "./scenes/Scenes";
import { Starfield } from "./scenes/Starfield";
import type { AssetEntry, Caption, EpisodeData, EpisodeProps, Scene } from "./types";

const FONT = "'Inter', 'Helvetica Neue', Arial, sans-serif";
const CROSSFADE = 12;

/** Shows the narration words around the current moment; the current word is highlighted. */
const Captions: React.FC<{ captions: Caption[]; offset: number; vertical: boolean }> = ({ captions, offset, vertical }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = offset + frame / fps;
  const idx = captions.findIndex((c) => t >= c.start && t < c.end + 0.15);
  if (idx < 0) return null;
  const per = vertical ? 3 : 6; // fewer words on the narrow Short screen
  // groups of `per` words that never run across the end of a sentence
  let chunk = 0;
  let end = 0;
  while (end <= idx) {
    chunk = end;
    end += 1;
    const stop = vertical ? /[.,!?…:;]$/ : /[.!?…]$/;
    const width = () => captions.slice(chunk, end + 1).map((c) => c.text).join(" ").length;
    while (end < captions.length && end - chunk < per && !stop.test(captions[end - 1].text) && (!vertical || width() <= 21)) end += 1;
    if (vertical && end - chunk === per && end < captions.length && stop.test(captions[end].text)) end -= 1;
  }
  const words = captions.slice(chunk, end);
  return (
    <div
      style={{
        position: "absolute",
        left: vertical ? 60 : 160,
        right: vertical ? 60 : 160,
        bottom: vertical ? 420 : 56,
        display: "flex",
        flexWrap: "wrap",
        width: "fit-content",
        margin: "0 auto",
        padding: vertical ? "14px 34px 18px" : "8px 24px 10px",
        borderRadius: 22,
        background: "rgba(4,6,15,0.62)", // readable on bright star surfaces too
        justifyContent: "center",
        columnGap: vertical ? 18 : 14,
        fontFamily: FONT,
        fontWeight: 800,
        fontSize: vertical ? 64 : 44,
        lineHeight: 1.2,
      }}
    >
      {words.map((w, i) => (
        <span
          key={chunk + i}
          style={{ color: chunk + i === idx ? "#ffd36b" : "#ffffff", textShadow: "0 3px 14px rgba(0,0,0,0.85)" }}
        >
          {w.text}
        </span>
      ))}
    </div>
  );
};

const Brand: React.FC<{ vertical: boolean }> = ({ vertical }) => (
  <div
    style={{
      position: "absolute",
      right: vertical ? 60 : 48,
      top: vertical ? 90 : 36,
      fontFamily: FONT,
      fontWeight: 800,
      letterSpacing: 6,
      fontSize: vertical ? 34 : 24,
      color: "rgba(255,255,255,0.75)",
    }}
  >
    STELLARCANE
  </div>
);

/** What the viewer is looking at: real NASA image, or 3D animation (and whether it is to scale). */
const FILM_TAG = { starflight: "REAL STAR POSITIONS · HIPPARCOS", hill: "ILLUSTRATION", hillclose: "ILLUSTRATION", camp: "ILLUSTRATION", shore: "IMAGINED VIEW", jet: "IMAGINED VIEW · NOT TO SCALE", pull: "TRUE RELATIVE SIZE", dive: "ILLUSTRATION", swallow: "STAR AND ORBITS TO SCALE", limb: "ILLUSTRATION", infrared: "ILLUSTRATION", edge: "ILLUSTRATION", compare: "TRUE RELATIVE SIZE", cloud: "ILLUSTRATION", resize: "ILLUSTRATION", point: "ILLUSTRATION", cluster: "ILLUSTRATION", hrd: "REAL STAR DATA · HIPPARCOS", gauge: "PUBLISHED VALUES", sight: "NOT TO SCALE", galaxy: "ILLUSTRATION · DISTANCES TO SCALE", cutaway: "ILLUSTRATION · NOT TO SCALE", eclipse: "ILLUSTRATION", profile: "ILLUSTRATION" } as const;
const tagFor = (scene: Scene, asset?: AssetEntry): string | null => {
  const hasAsset = !!asset;
  if (scene.type === "film") return scene.tag ?? FILM_TAG[scene.shot];
  if (scene.type === "clip") return asset ? (asset.real ?? "REAL IMAGE · NASA") : null;
  if (scene.type === "scene3d") {
    const toScale = scene.toScale ?? (scene.shot !== "orbit" && scene.shot !== "crowd");
    if (scene.shot === "engulf") return "3D ANIMATION · ORBITS TO SCALE";
    if (scene.shot === "fill") return "3D ANIMATION · ILLUSTRATION";
    return toScale ? "3D ANIMATION · TRUE SCALE" : "3D ANIMATION · NOT TO SCALE";
  }
  if (scene.type === "sky") return "ILLUSTRATION";
  if ((scene.type === "image" || scene.type === "fact") && hasAsset) return "REAL IMAGE · NASA";
  return null;
};

const Overlay: React.FC<{ scene: Scene; asset?: AssetEntry; vertical: boolean; dur: number }> = ({ scene, asset, vertical, dur }) => {
  const frame = useCurrentFrame();
  const tag = tagFor(scene, asset);
  const o = interpolate(frame, [8, 18, dur - 8, dur], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const x = interpolate(frame, [8, 18], [-30, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const gold = "#ffd36b";
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: "white" }}>
      {tag ? (
        <div style={{ position: "absolute", right: vertical ? 60 : 48, top: vertical ? 134 : 66, fontSize: vertical ? 22 : 16, letterSpacing: 3, color: gold, opacity: o }}>
          {tag}
        </div>
      ) : null}
      {scene.card ? (
        <div
          style={{
            position: "absolute",
            left: vertical ? 60 : 48,
            top: vertical ? 200 : 40,
            opacity: o,
            transform: `translateX(${x}px)`,
            background: "rgba(8,10,20,0.62)",
            borderLeft: `${vertical ? 8 : 6}px solid ${gold}`,
            padding: vertical ? "22px 30px" : "14px 22px",
            borderRadius: 10,
            maxWidth: vertical ? 760 : 620,
          }}
        >
          {scene.card.kind ? <div style={{ fontSize: vertical ? 28 : 18, letterSpacing: 4, color: gold, fontWeight: 700 }}>{scene.card.kind}</div> : null}
          <div style={{ fontSize: vertical ? 60 : 40, fontWeight: 900, letterSpacing: 2 }}>{scene.card.title}</div>
          {scene.card.text ? <div style={{ fontSize: vertical ? 34 : 24, opacity: 0.9 }}>{scene.card.text}</div> : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const Fade3D: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" }) }}>{children}</AbsoluteFill>;
};

/** Bright flash at a big moment. */
const Flash: React.FC = () => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 42%, #fff1d0, #ffb870)", opacity: 0.85 * Math.exp(-frame / 3.2), mixBlendMode: "screen" }} />;
};

const SceneView: React.FC<{ scene: Scene; data: EpisodeData; episode: string; vertical: boolean; dur: number }> = ({
  scene,
  data,
  episode,
  vertical,
  dur,
}) => {
  const asset = data.assets[scene.useAssetOf ?? scene.id];
  switch (scene.type) {
    case "title":
      return <TitleView scene={scene} vertical={vertical} dur={dur} />;
    case "image":
      return <ImageView scene={scene} asset={asset} episode={episode} vertical={vertical} dur={dur} />;
    case "fact":
      return <FactView scene={scene} asset={asset} episode={episode} vertical={vertical} dur={dur} />;
    case "sky":
      return (
        <Fade3D>
          <SkyView scene={scene} vertical={vertical} dur={dur} />
        </Fade3D>
      );
    case "film": {
      const file = data.film[scene.id]?.[vertical ? "tall" : "wide"];
      return (
        <Fade3D>{file ? <OffthreadVideo muted src={staticFile(`episodes/${episode}/${file}`)} /> : <Starfield seed={scene.id} />}</Fade3D>
      );
    }
    case "clip":
      return <ClipView scene={scene} asset={asset} episode={episode} vertical={vertical} dur={dur} />;
    case "outro":
      return <OutroView scene={scene} vertical={vertical} dur={dur} />;
    case "scene3d":
      return (
        <Fade3D>
          <Scene3DView scene={scene} dur={dur} />
        </Fade3D>
      );
  }
};

export const Episode: React.FC<EpisodeProps & { vertical: boolean }> = ({ episode, data, vertical, short }) => {
  const { fps } = useVideoConfig();
  if (!data) return null;
  const placed = layout(data, vertical, short);
  const audio = data.audio ? staticFile(`episodes/${episode}/${data.audio}`) : null;
  // scenes that follow each other in the narration share one audio run; a jump starts a new one
  const runs: { at: number; start: number; end: number }[] = [];
  for (const p of placed) {
    const last = runs[runs.length - 1];
    if (last && Math.abs(last.end - p.start) < 0.01) last.end = p.start + p.duration;
    else runs.push({ at: p.at, start: p.start, end: p.start + p.duration });
  }
  const f = (sec: number) => Math.round(sec * fps);
  const music = vertical ? `music-short-${short ?? shortsOf(data.config)[0]?.id ?? "a"}.mp3` : "music-long.mp3";

  return (
    <AbsoluteFill style={{ backgroundColor: "#04060f" }}>
      {placed.map(({ scene, at, duration }, i) => {
        const own = Math.max(1, f(at + duration) - f(at));
        // each scene stays 12 frames longer so the next one fades in on top of it (crossfade, no black dip)
        const seqLen = own + (i < placed.length - 1 ? CROSSFADE : 0);
        return (
          <Sequence key={scene.id} from={f(at)} durationInFrames={seqLen} name={scene.id}>
            <SceneView scene={scene} data={data} episode={episode} vertical={vertical} dur={own} />
            <Overlay scene={scene} asset={data.assets[scene.useAssetOf ?? scene.id]} vertical={vertical} dur={own} />
            {scene.hit && i > 0 ? <Flash /> : null}
          </Sequence>
        );
      })}
      {runs.map((r) => (
        <Sequence key={r.at} from={f(r.at)} durationInFrames={Math.max(1, f(r.at + r.end - r.start) - f(r.at))} name="narration">
          {audio ? <Audio src={audio} trimBefore={f(r.start)} volume={data.music.includes(music) ? 0.7 : 1} /> : null}
          {vertical && data.captions.length ? (
            <Captions captions={data.captions.filter((c) => c.start >= r.start - 0.01 && c.start < r.end)} offset={r.start} vertical />
          ) : null}
        </Sequence>
      ))}
      {data.music.includes(music) ? <Audio src={staticFile(`episodes/${episode}/${music}`)} /> : null}
      <Brand vertical={vertical} />
    </AbsoluteFill>
  );
};

/** Total frames for the long video or one Short. */
export const totalFrames = (data: EpisodeData, vertical: boolean, short?: string) => {
  const p = layout(data, vertical, short);
  const last = p[p.length - 1];
  return last ? Math.max(1, Math.round((last.at + last.duration) * data.config.fps)) : data.config.fps;
};
