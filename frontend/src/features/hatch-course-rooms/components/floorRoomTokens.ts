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

/** Dashboard blue (`--sn-dash-brand` ≈ #4f8ef7); completed = emerald green */
export function getRoomTokens(variant: RoomVariant): RoomTokens {
  switch (variant) {
    case 'completed':
      return {
        bg: '#0d2b1f',
        wall: '#164a38',
        floor: '#0a1f16',
        accent: '#4ade80',
        accentDim: '#16a34a',
        furniture: '#bbf7d0',
        border: '#22c55e',
        glow: 'rgba(34,197,94,0.35)',
        textColor: '#ffffff',
      };

    case 'active':
      return {
        bg: '#0f1729',
        wall: '#1e3a5f',
        floor: '#0c1424',
        accent: '#4f8ef7',
        accentDim: '#2563eb',
        furniture: '#dbeafe',
        border: '#4f8ef7',
        glow: 'rgba(79,142,247,0.38)',
        textColor: '#ffffff',
      };

    case 'locked':
    default:
      return {
        bg: '#161b22',
        wall: '#21262d',
        floor: '#0d1117',
        accent: '#484f58',
        accentDim: '#30363d',
        furniture: '#8b949e',
        border: '#30363d',
        glow: 'transparent',
        textColor: '#8b949e',
      };
  }
}
