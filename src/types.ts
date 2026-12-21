export type SceneBase = {
  id: string;
  /** Narration line read by the cloned voice (Kaggle notebook reads this). */
  narration?: string;
  /** Fallback length in seconds when no timing.json exists yet. */
  seconds: number;
  /** Reuse the image of another scene (e.g. "s02") instead of searching a new one. */
  useAssetOf?: string;
};

export type TitleScene = SceneBase & { type: "title"; text: string; subtitle?: string };
export type ImageScene = SceneBase & {
  type: "image";
  /** NASA Image Library search query (scripts/fetch-nasa.mjs). */
  query: string;
  /** Optional: pin a specific NASA asset id instead of the top search hit. */
  nasaId?: string;
  caption?: string;
};
export type FactScene = SceneBase & { type: "fact"; value: string; label: string; query?: string };
export type OutroScene = SceneBase & { type: "outro"; text: string; next?: string };

export type Scene = TitleScene | ImageScene | FactScene | OutroScene;

export type VideoConfig = {
  id: string;
  title: string;
  series: string;
  episode: number;
  fps: number;
  scenes: Scene[];
  /** Contiguous scene ids that form the vertical Short. */
  short: { scenes: string[] };
};

export type AssetEntry = { file: string; title: string; nasaId: string; credit: string };
export type Assets = Record<string, AssetEntry>;

/** Written by the Kaggle notebook: seconds from the start of narration.wav. */
export type Timing = { total: number; scenes: Record<string, { start: number; duration: number }> };

/** Written by the Kaggle notebook (Whisper word timestamps). */
export type Caption = { text: string; start: number; end: number };

export type EpisodeData = {
  config: VideoConfig;
  assets: Assets;
  timing: Timing | null;
  captions: Caption[];
  hasAudio: boolean;
};

export type EpisodeProps = { episode: string; data?: EpisodeData };
