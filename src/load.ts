import { staticFile } from "remotion";
import type { Assets, Caption, EpisodeData, Scene, ShortDef, Timing, VideoConfig } from "./types";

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
    film: (await tryJson<EpisodeData["film"]>(`${base}/film/index.json`)) ?? {},
    music: (await tryJson<string[]>(`${base}/music.json`)) ?? [],
    assets: (await tryJson<Assets>(`${base}/assets.json`)) ?? {},
    timing: await tryJson<Timing>(`${base}/timing.json`),
    captions: (await tryJson<Caption[]>(`${base}/captions.json`)) ?? [],
    audio: (await exists(`${base}/narration.mp3`)) ? "narration.mp3" : (await exists(`${base}/narration.wav`)) ? "narration.wav" : null,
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

/** All Shorts of an episode, whichever way video.json declares them. */
export const shortsOf = (c: VideoConfig): ShortDef[] => {
  if (c.shorts?.length) return c.shorts;
  if (c.short) return [{ id: "a", scenes: c.short.scenes }];
  return c.format === "short" ? [{ id: "a", scenes: c.scenes.map((s) => s.id) }] : [];
};

/** `at` = second in this video; `start` = second in the narration file. */
export type Placed = { scene: Scene; start: number; duration: number; at: number };

/** Scenes of the long video, or of one Short in the order the Short lists them. */
export const layout = (data: EpisodeData, vertical: boolean, shortId?: string): Placed[] => {
  const all = sceneTimes(data.config.scenes, data.timing);
  let picked = all;
  if (vertical) {
    const shorts = shortsOf(data.config);
    const def = shortId ? shorts.find((s) => s.id === shortId) : shorts[0];
    if (!def) throw new Error(`Short "${shortId ?? ""}" not found in video.json`);
    picked = def.scenes.map((id) => {
      const hit = all.find((s) => s.scene.id === id);
      if (!hit) throw new Error(`Short "${def.id}": scene "${id}" does not exist`);
      return hit;
    });
  }
  let at = 0;
  return picked.map((p) => {
    const out = { ...p, at };
    at += p.duration;
    return out;
  });
};
