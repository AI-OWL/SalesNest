export type PipelineGraphicVariant = 'completed' | 'active' | 'locked';

/** Same HSL tokens as isometric buildings — reused for K5 car silhouettes. */
export function getPipelineBuildingTokens(variant: PipelineGraphicVariant) {
  const pre = '--pipeline-building-' + variant;
  return {
    front: `hsl(var(${pre}-front))`,
    side: `hsl(var(${pre}-side))`,
    roof: `hsl(var(${pre}-roof))`,
    win: `hsl(var(--pipeline-building-win) / var(--pipeline-building-win-opacity))`,
    winLit: `hsl(var(--pipeline-building-win) / var(--pipeline-building-win-lit-opacity))`,
    glow: `hsl(var(${pre}-glow) / 0.22)`,
    door: `hsl(var(--pipeline-building-door-overlay) / var(--pipeline-building-door-overlay-opacity))`,
    platform: `hsl(var(${pre}-platform) / 0.22)`,
    shadow: `hsl(var(--pipeline-road-shadow) / 0.14)`,
  };
}
