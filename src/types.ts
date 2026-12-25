import type { BodyRef } from "./three/bodies";

export type SceneBase = {
  id: string;
  /** Narration line read by the cloned voice (Kaggle notebook reads this). */
  narration?: string;
  /** German translation of the line, for the second audio track. */
  narrationDe?: string;
  /** Turkish meaning, shown to the channel owner in the preview gallery only. */
  narrationTr?: string;
  /** Fallback length in seconds when no timing.json exists yet. */
  seconds: number;
  /** Reuse the image of another scene (e.g. "s02") instead of searching a new one. */
  useAssetOf?: string;
  /** Info card top-left. kind: e.g. "CONFIRMED · NASA", "ESTIMATE · Black & Mittal 2015", "ILLUSTRATION". */
  card?: { title: string; text?: string; kind?: string };
  /** Big moment: short flash and a deep hit in the music when this scene starts. */
  hit?: boolean;
  /** how this scene follows the one before; usually chosen by itself (joinOf in Episode.tsx) */
  join?: "fade" | "slide" | "through" | "flash";
  /** own sound effects instead of the usual ones of the shot: names in film/sfx, `at` = seconds or a spoken word */
  sfx?: { s: string; at?: number | string; g?: number; loop?: boolean }[];
};

/** Film scene drawn in advance by film/render_film.py. All extra fields are read there. */
export type FilmScene = SceneBase & {
  type: "film";
  /** hill / hillclose = person under the night sky · camp = ice-age camp · shore = person facing the giant star · jet = airliner over the star · pull = Sun vanishes before the giant · dive = flight through the stars */
  shot: "starflight" | "hill" | "hillclose" | "camp" | "shore" | "jet" | "pull" | "dive" | "swallow" | "limb" | "infrared" | "edge" | "compare" | "cloud" | "resize" | "point" | "cluster" | "hrd" | "gauge" | "sight" | "galaxy" | "cutaway" | "eclipse" | "profile";
  /** settings of the explaining scenes, see film/info.py */
  mode?: "giants" | "life" | "near" | "both" | "star" | "lmc" | "core" | "balance";
  max?: number; limitAt?: string; steady?: boolean; l?: number; ly?: number; side?: 1 | -1; planet?: number; view?: "side" | "high" | "near";
  /** cloud: which kind of gas and dust (list in film/render_film.py), other shape with another seed */
  look?: string;
  seed?: number;
  /** right-top label, if the usual one of the shot does not fit */
  tag?: string;
  /** resize, limb, compare, hill: settings read by film/render_film.py */
  tint?: number | number[];
  count?: boolean;
  label?: string;
  limit?: number;
  limitLabel?: string;
  halo?: number;
  toggle?: boolean;
  lap?: boolean;
  pulse?: number;
  shake?: boolean;
  collapse?: boolean;
  fill?: number;
  speed?: number;
  drift?: boolean;
  ball?: boolean;
  out?: boolean;
  sky?: "orion" | "milkyway";
  mark?: string;
  ratio?: number;
  size?: number;
  toward?: "us";
  /** starflight: which constellation, which part of the flight (0 = from Earth, 1 = from the side, up to 1.2 = drift), names, Sun */
  figure?: "orion" | "bigdipper" | "cassiopeia";
  from?: number;
  to?: number;
  labels?: "in" | "on";
  sun?: "in" | "on";
  lines?: boolean;
  items?: { label: string; r?: number; text?: string; tint?: number; lo?: number; hi?: number; v?: number; to?: number; toAt?: string; at?: string; shaky?: number; color?: number[] }[];
};
/** Real footage, found by scripts/find-clips.mjs (NASA first, then Pexels). `fallback` = NASA photo search if no footage fits. */
export type ClipScene = SceneBase & { type: "clip"; query: string; source?: "nasa" | "pexels"; clipId?: string; fallback?: string; tone?: "any"; pick?: number; avoid?: string; show?: string; not?: string[]; photo?: { nasaId?: string; url?: string; credit?: string; real?: string; link?: string; title?: string } };

export type TitleScene = SceneBase & { type: "title"; text: string; subtitle?: string };
export type ImageScene = SceneBase & {
  type: "image";
  /** NASA Image Library search query (scripts/fetch-nasa.mjs). */
  query: string;
  /** Optional: pin a specific NASA asset id instead of the top search hit. */
  nasaId?: string;
  caption?: string;
};
export type FactScene = SceneBase & { type: "fact"; value: string; label: string; query?: string; graphic?: Graphic };
/** Small animated chart under the number of a fact scene. */
export type Graphic =
  | { kind: "tally"; total: number; on: number }
  | { kind: "dots"; total: number; on: number }
  | { kind: "timeline"; end: string; marks: { at: number; label: string }[]; fill?: number }
  | { kind: "balance"; left: string; right: string; tilt: number }
  | { kind: "bars"; items: { label: string; value: number }[]; unit?: string }
  | { kind: "travel"; from: string; to: string }
  | { kind: "sizes"; items: { label: string; r: number; color: string }[] };
/** Night sky over a dark landscape. target.found=false → the search circle finds nothing. */
export type SkyScene = SceneBase & { type: "sky"; target: { label: string; found: boolean; color?: string } };
export type OutroScene = SceneBase & { type: "outro"; text: string; next?: string };

export type Scene3D = SceneBase & {
  type: "scene3d";
  /** ladder = small→big zoom-out · closeup = one body turning · orbit = orbiter on a path · rings = body + rings/limit sphere */
  shot: "ladder" | "closeup" | "orbit" | "rings" | "lineup" | "crowd" | "engulf" | "fill";
  /** closeup camera */
  view?: "front" | "limb" | "side" | "surface" | "approach";
  flip?: boolean;
  /** engulf: start radius (Earth radii) · fill: number, size (0–1) and colour of the small bodies */
  from?: number;
  count?: number;
  dot?: number;
  dotColor?: string;
  /** ladder: bodies from small to big, e.g. ["earth","jupiter","sun"] or inline {name,radius,star,color} */
  bodies?: BodyRef[];
  /** closeup / orbit centre / rings */
  body?: BodyRef;
  orbiter?: BodyRef;
  /** orbit: path radius in centre-body radii (default 6) · turns: fraction of a full orbit shown */
  distance?: number;
  turns?: number;
  /** rings: draw rings even if the body has none · limit: red sphere radius in body radii (e.g. Roche limit) */
  showRing?: boolean;
  limit?: number;
  /** crowd: one dot per star, by group (up to a few thousand) · highlight: indexes of the groups to light up · reveal: dots appear one by one */
  groups?: { count: number; color: string; size?: number; label?: string }[];
  highlight?: number[];
  reveal?: boolean;
  /** false → top-right tag says NOT TO SCALE (default: true for ladder/closeup, false for orbit) */
  toScale?: boolean;
};

export type Scene = TitleScene | ImageScene | FactScene | OutroScene | Scene3D | SkyScene | FilmScene | ClipScene;

export type VideoConfig = {
  id: string;
  title: string;
  series: string;
  episode: number;
  fps: number;
  scenes: Scene[];
  /** "short" = stand-alone Short episode: no long video, all scenes form one Short. */
  format?: "long" | "short";
  /** Test episode: skips the length and variety rules. */
  pilot?: boolean;
  /** every film scene shows another side of the star */
  vary?: boolean;
  /** 2–3 vertical Shorts cut from this episode. Scene order is free (a later scene can be the hook). */
  shorts?: ShortDef[];
  cover?: Cover;
  /** Old form with a single Short; still accepted. */
  short?: { scenes: string[] };
};

/** Cover picture, made by scripts/kapak.py: at most 3 words that do not repeat the title */
export type Cover = { scene?: string; text?: string[]; at?: number; crop?: [number, number, number]; pos?: "tl" | "bl" | "tr" | "br" | "t" | "b" };

export type ShortDef = {
  cover?: Cover; id: string; title?: string; scenes: string[] };

export type AssetEntry = { file: string; title: string; nasaId: string; credit: string; video?: boolean; seconds?: number; real?: string };
export type Assets = Record<string, AssetEntry>;

/** Written by the Kaggle notebook: seconds from the start of the narration. */
export type Timing = { total: number; scenes: Record<string, { start: number; duration: number }> };

/** Written by the Kaggle notebook (Whisper word timestamps). */
export type Caption = { text: string; start: number; end: number };

export type EpisodeData = {
  config: VideoConfig;
  assets: Assets;
  timing: Timing | null;
  captions: Caption[];
  /** File name of the narration in the episode folder, or null. */
  audio: string | null;
  /** Film scenes that are ready: scene id → file per picture shape. */
  film: Record<string, { wide?: string; tall?: string }>;
  /** Music files that are ready (music-long.mp3, music-short-<id>.mp3). */
  music: string[];
};

export type EpisodeProps = { episode: string; /** Which Short to render (id in `shorts`). */ short?: string; data?: EpisodeData };
