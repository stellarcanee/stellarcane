import { staticFile } from "remotion";
import type { Assets, Caption, EpisodeData, Scene, Timing, VideoConfig } from "./types";

const tryJson = async <T,>(path: string): Promise<T | null> => {
  try {
    const res = await fetch(staticFile(path));
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
};

const exists = async (path: string) => {
  try {
    const res = await fetch(staticFile(path), { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
};

export const loadEpisode = async (episode: string): Promise<EpisodeData> => {
  const base = `episodes/${episode}`;
  const config = await tryJson<VideoConfig>(`${base}/video.json`);
  if (!config) throw new Error(`public/${base}/video.json not found`);
  return {
    config,
    assets: (await tryJson<Assets>(`${base}/assets.json`)) ?? {},
    timing: await tryJson<Timing>(`${base}/timing.json`),
    captions: (await tryJson<Caption[]>(`${base}/captions.json`)) ?? [],
    hasAudio: await exists(`${base}/narration.wav`),
  };
};

/** Start (s) and length (s) of each scene: narration timing if present, else the fallback seconds. */
export const sceneTimes = (scenes: Scene[], timing: Timing | null) => {
  let cursor = 0;
  return scenes.map((s) => {
    const t = timing?.scenes[s.id];
    const start = t ? t.start : cursor;
    const duration = t ? t.duration : s.seconds;
    cursor = start + duration;
    return { scene: s, start, duration };
  });
};
