export type RoomVariant = 'completed' | 'active' | 'locked';

export interface RoomTokens {
  bg: string;
  wall: string;
  floor: string;
  accent: string;
  accentDim: string;
  furniture: string;
  border: string;
  glow: string;
  textColor: string;
}

export function getRoomTokens(variant: RoomVariant): RoomTokens {
  switch (variant) {
    case 'completed':
      return {
        bg:         '#0d2b1f', // Lightened from #061a12
        wall:       '#164a38', // Lightened from #0a2e22
        floor:      '#0a1f16',
        accent:     '#56d364',
        accentDim:  '#1D9E75',
        furniture:  '#b4f2c4', // Very light for visibility
        border:     '#56d364',
        glow:       'rgba(86,211,100,0.3)',
        textColor:  '#ffffff',
      };

    case 'active':
      return {
        bg:         '#0d1d36', // Lightened from #030d1f
        wall:       '#1c355e', // Lightened from #071a3e
        floor:      '#050c1a',
        accent:     '#58a6ff',
        accentDim:  '#1f6feb',
        furniture:  '#c9e1ff', // Light blue-white for visibility
        border:     '#58a6ff',
        glow:       'rgba(56,139,253,0.4)',
        textColor:  '#ffffff',
      };

    case 'locked':
    default:
      return {
        bg:         '#161b22',
        wall:       '#21262d',
        floor:      '#0d1117',
        accent:     '#484f58',
        accentDim:  '#30363d',
        furniture:  '#8b949e', // Muted grey but visible
        border:     '#30363d',
        glow:       'transparent',
        textColor:  '#8b949e',
      };
  }
}