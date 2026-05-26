/** Shared podium card shell — neutral panels with clear medal accents in both themes. */
export const PODIUM_CARD_BASE =
  'relative flex w-full flex-col justify-between overflow-hidden rounded-[22px] border bg-[color:var(--s2)] p-5 text-left shadow-[0_14px_34px_rgba(15,23,42,0.08)] transition-[border-color,background-color,box-shadow,transform] duration-200 before:absolute before:inset-x-0 before:top-0 before:h-1 motion-safe:hover:-translate-y-0.5 hover:bg-[color:var(--s3)] hover:shadow-[0_18px_42px_rgba(15,23,42,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]'

/** Gold / silver / bronze accents for 1st · 2nd · 3rd place. */
export const PODIUM_THEME = {
  1: {
    shell:
      'border-[color:color-mix(in_oklab,#f59e0b_34%,var(--line2))] ring-1 ring-[color:color-mix(in_oklab,#f59e0b_16%,transparent)] before:bg-[#f59e0b] md:min-h-[300px] md:z-10',
    rankBadge:
      'border-[color:color-mix(in_oklab,#f59e0b_48%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_22%,var(--s2))] text-[color:var(--t1)] ring-1 ring-[color:color-mix(in_oklab,#f59e0b_16%,transparent)]',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-[#d97706]',
    avatar:
      'border border-[color:color-mix(in_oklab,#f59e0b_54%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_22%,var(--s2))] text-[color:var(--t1)]',
    xpClass: 'text-[#d97706]',
    innerWell:
      'border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]',
    youBadge:
      'bg-[color:color-mix(in_oklab,#f59e0b_18%,var(--s2))] text-[color:var(--t1)] ring-1 ring-[color:color-mix(in_oklab,#f59e0b_32%,var(--line2))]',
    youRing: 'ring-2 ring-amber-500/35 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  2: {
    shell:
      'border-[color:color-mix(in_oklab,#94a3b8_38%,var(--line2))] ring-1 ring-[color:color-mix(in_oklab,#94a3b8_16%,transparent)] before:bg-[#94a3b8] md:min-h-[272px]',
    rankBadge:
      'border-[color:color-mix(in_oklab,#94a3b8_52%,var(--line2))] bg-[color:color-mix(in_oklab,#94a3b8_24%,var(--s2))] text-[color:var(--t1)] ring-1 ring-[color:color-mix(in_oklab,#94a3b8_18%,transparent)]',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-[color:color-mix(in_oklab,#94a3b8_72%,var(--t1))]',
    avatar:
      'border border-[color:color-mix(in_oklab,#94a3b8_54%,var(--line2))] bg-[color:color-mix(in_oklab,#94a3b8_22%,var(--s2))] text-[color:var(--t1)]',
    xpClass: 'text-[color:color-mix(in_oklab,#94a3b8_82%,var(--t1))]',
    innerWell:
      'border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]',
    youBadge:
      'bg-[color:color-mix(in_oklab,#94a3b8_18%,var(--s2))] text-[color:var(--t1)] ring-1 ring-[color:color-mix(in_oklab,#94a3b8_32%,var(--line2))]',
    youRing: 'ring-2 ring-slate-400/30 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  3: {
    shell:
      'border-[color:color-mix(in_oklab,#f97316_34%,var(--line2))] ring-1 ring-[color:color-mix(in_oklab,#f97316_16%,transparent)] before:bg-[#f97316] md:min-h-[260px]',
    rankBadge:
      'border-[color:color-mix(in_oklab,#f97316_48%,var(--line2))] bg-[color:color-mix(in_oklab,#f97316_22%,var(--s2))] text-[color:var(--t1)] ring-1 ring-[color:color-mix(in_oklab,#f97316_16%,transparent)]',
    placeLabel: 'text-[10px] font-bold uppercase tracking-[0.14em] text-[#ea580c]',
    avatar:
      'border border-[color:color-mix(in_oklab,#f97316_54%,var(--line2))] bg-[color:color-mix(in_oklab,#f97316_22%,var(--s2))] text-[color:var(--t1)]',
    xpClass: 'text-[#ea580c]',
    innerWell:
      'border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]',
    youBadge:
      'bg-[color:color-mix(in_oklab,#f97316_18%,var(--s2))] text-[color:var(--t1)] ring-1 ring-[color:color-mix(in_oklab,#f97316_32%,var(--line2))]',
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
