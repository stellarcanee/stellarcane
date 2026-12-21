import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { sceneTimes } from "./load";
import { FactView, ImageView, OutroView, TitleView } from "./scenes/Scenes";
import type { Caption, EpisodeData, EpisodeProps, Scene } from "./types";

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
  const chunk = Math.floor(idx / per) * per;
  const words = captions.slice(chunk, chunk + per);
  return (
    <div
      style={{
        position: "absolute",
        left: vertical ? 60 : 160,
        right: vertical ? 60 : 160,
        bottom: vertical ? 420 : 56,
        display: "flex",
        flexWrap: "wrap",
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
      left: vertical ? 60 : 48,
      top: vertical ? 90 : 36,
      fontFamily: FONT,
      fontWeight: 800,
      letterSpacing: 6,
      fontSize: vertical ? 34 : 24,
      color: "rgba(255,255,255,0.7)",
    }}
  >
    STELLARCANE
  </div>
);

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
    case "outro":
      return <OutroView scene={scene} vertical={vertical} dur={dur} />;
  }
};

export const Episode: React.FC<EpisodeProps & { vertical: boolean }> = ({ episode, data, vertical }) => {
  const { fps } = useVideoConfig();
  if (!data) return null;
  const all = sceneTimes(data.config.scenes, data.timing);
  const picked = vertical ? all.filter((s) => data.config.short.scenes.includes(s.scene.id)) : all;
  const offset = picked.length ? picked[0].start : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#04060f" }}>
      {picked.map(({ scene, start, duration }, i) => {
        const from = Math.round((start - offset) * fps);
        const own = Math.max(1, Math.round(duration * fps));
        // each scene stays 12 frames longer so the next one fades in on top of it (crossfade, no black dip)
        const seqLen = own + (i < picked.length - 1 ? CROSSFADE : 0);
        return (
          <Sequence key={scene.id} from={from} durationInFrames={seqLen} name={scene.id}>
            <SceneView scene={scene} data={data} episode={episode} vertical={vertical} dur={own} />
          </Sequence>
        );
      })}
      {data.hasAudio ? (
        <Audio src={staticFile(`episodes/${episode}/narration.wav`)} trimBefore={Math.round(offset * fps)} />
      ) : null}
      {data.captions.length ? <Captions captions={data.captions} offset={offset} vertical={vertical} /> : null}
      <Brand vertical={vertical} />
    </AbsoluteFill>
  );
};

/** Total frames for the long video or the Short. */
export const totalFrames = (data: EpisodeData, vertical: boolean) => {
  const all = sceneTimes(data.config.scenes, data.timing);
  const picked = vertical ? all.filter((s) => data.config.short.scenes.includes(s.scene.id)) : all;
  if (!picked.length) return data.config.fps;
  const first = picked[0].start;
  const last = picked[picked.length - 1];
  return Math.max(1, Math.round((last.start + last.duration - first) * data.config.fps));
};
