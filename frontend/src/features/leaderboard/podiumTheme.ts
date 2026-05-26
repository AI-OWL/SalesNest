/** Shared podium card shell — flat tinted panels, no glow or shine. */
export const PODIUM_CARD_BASE =
  'relative flex w-full flex-col justify-between rounded-2xl border bg-[color:var(--s1)] p-5 text-left transition-[border-color,background-color] duration-200 hover:border-[color:rgba(255,255,255,0.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--line2)]'

/** Gold / silver / bronze accents for 1st · 2nd · 3rd place. */
export const PODIUM_THEME = {
  1: {
    shell: 'border-[color:var(--line2)] bg-amber-500/[0.06] md:min-h-[300px] md:z-10',
    rankBadge: 'border-amber-500/40 bg-amber-500/12 text-amber-200',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-amber-400/85',
    avatar: 'border border-amber-500/30 bg-amber-500/18 text-amber-100',
    xpClass: 'text-amber-300/95',
    innerWell: 'border-amber-500/20 bg-[color:var(--s2)]/70',
    youBadge: 'bg-amber-500/15 text-amber-100 ring-1 ring-amber-500/30',
    youRing: 'ring-2 ring-amber-500/35 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  2: {
    shell: 'border-slate-400/30 bg-slate-400/[0.05] md:min-h-[272px]',
    rankBadge: 'border-slate-400/35 bg-slate-400/12 text-slate-100',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300/85',
    avatar: 'border border-slate-400/28 bg-slate-400/14 text-slate-100',
    xpClass: 'text-slate-200',
    innerWell: 'border-slate-400/18 bg-[color:var(--s2)]/70',
    youBadge: 'bg-slate-400/15 text-slate-100 ring-1 ring-slate-400/30',
    youRing: 'ring-2 ring-slate-400/30 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  3: {
    shell: 'border-orange-700/35 bg-orange-900/[0.08] md:min-h-[260px]',
    rankBadge: 'border-orange-600/35 bg-orange-900/25 text-orange-100',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-orange-400/85',
    avatar: 'border border-orange-700/35 bg-orange-900/30 text-orange-100',
    xpClass: 'text-orange-300/95',
    innerWell: 'border-orange-700/22 bg-[color:var(--s2)]/70',
    youBadge: 'bg-orange-700/20 text-orange-100 ring-1 ring-orange-600/35',
    youRing: 'ring-2 ring-orange-600/35 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
} as const satisfies Record<
  1 | 2 | 3,
  {
    shell: string
    rankBadge: string
    placeLabel: string
    avatar: string
    xpClass: string
    innerWell: string
    youBadge: string
    youRing: string
  }
>
