/** Shared grid for roster header + rows (markets-style density, session semantics). */
export const SESSION_ROSTER_GRID_STYLE = {
  gridTemplateColumns:
    'minmax(240px,1.65fr) 128px 76px 104px minmax(120px,1fr) minmax(120px,0.9fr)',
  columnGap: '10px',
} as const

export const SESSION_ROSTER_MIN_WIDTH_PX = 920
