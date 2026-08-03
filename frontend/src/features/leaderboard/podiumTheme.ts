/** Shared podium card shell , neutral panels; rank is shown via badge/label only. */
export const PODIUM_CARD_BASE =
  'relative flex w-full flex-col justify-between overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 text-left transition-[background-color,border-color,box-shadow,transform] duration-200 motion-safe:hover:-translate-y-0.5 hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25'

/** Gold / silver / bronze accents , badges and labels only, not card borders. */
export const PODIUM_THEME = {
  1: {
    shell: 'md:min-h-[300px] md:z-10',
    rankBadge:
      'border-[color:color-mix(in_oklab,#f59e0b_28%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_10%,var(--s1))] text-[#b45309] dark:text-[#fbbf24]',
    placeLabel: 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[#b45309] dark:text-[#fbbf24]',
    avatar: 'border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
    xpClass: 'text-[color:var(--t1)]',
    innerWell: 'bg-[color:var(--s1)]/80',
    youBadge: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]',
    youRing: 'ring-2 ring-[color:var(--blue)]/25 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  2: {
    shell: 'md:min-h-[272px]',
    rankBadge: 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)]',
    placeLabel: 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]',
    avatar: 'border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
    xpClass: 'text-[color:var(--t1)]',
    innerWell: 'bg-[color:var(--s1)]/80',
    youBadge: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]',
    youRing: 'ring-2 ring-[color:var(--blue)]/25 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  3: {
    shell: 'md:min-h-[260px]',
    rankBadge:
      'border-[color:color-mix(in_oklab,#ea580c_24%,var(--line2))] bg-[color:color-mix(in_oklab,#ea580c_8%,var(--s1))] text-[#c2410c] dark:text-[#fb923c]',
    placeLabel: 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c2410c] dark:text-[#fb923c]',
    avatar: 'border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
    xpClass: 'text-[color:var(--t1)]',
    innerWell: 'bg-[color:var(--s1)]/80',
    youBadge: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]',
    youRing: 'ring-2 ring-[color:var(--blue)]/25 ring-offset-2 ring-offset-[color:var(--bg)]',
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
