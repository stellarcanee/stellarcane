import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { Episode, totalFrames } from "./Episode";
import { loadEpisode } from "./load";
import type { EpisodeProps } from "./types";

const DEFAULT_EPISODE = "ep00-test";

const metadata =
  (vertical: boolean): CalculateMetadataFunction<EpisodeProps> =>
  async ({ props }) => {
    const data = await loadEpisode(props.episode);
    return {
      props: { ...props, data },
      fps: data.config.fps,
      durationInFrames: totalFrames(data, vertical, props.short),
    };
  };

const Long: React.FC<EpisodeProps> = (p) => <Episode {...p} vertical={false} />;
const Short: React.FC<EpisodeProps> = (p) => <Episode {...p} vertical />;

export const Root: React.FC = () => (
  <>
    <Composition
      id="Long"
      component={Long}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={300}
      defaultProps={{ episode: DEFAULT_EPISODE } as EpisodeProps}
      calculateMetadata={metadata(false)}
    />
    <Composition
      id="Short"
      component={Short}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={300}
      defaultProps={{ episode: DEFAULT_EPISODE } as EpisodeProps}
      calculateMetadata={metadata(true)}
    />
  </>
);
