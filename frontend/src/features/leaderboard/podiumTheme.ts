/** Shared podium card layout — metal border/background comes from `PODIUM_THEME[].card`. */
export const PODIUM_CARD_BASE =
  'relative flex w-full flex-col justify-between overflow-hidden rounded-xl p-5 text-left transition-[background-color,border-color,box-shadow,transform] duration-200 motion-safe:hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25'

/** Gold / silver / bronze podium shells — rank badge only (no separate 1st/2nd/3rd label). */
export const PODIUM_THEME = {
  1: {
    card:
      'border border-[color:color-mix(in_oklab,#fbbf24_52%,var(--line2))] bg-gradient-to-b from-[color:color-mix(in_oklab,#f59e0b_20%,var(--s2))] to-[color:color-mix(in_oklab,#f59e0b_9%,var(--s2))] shadow-[0_12px_36px_-14px_rgba(245,158,11,0.42)] hover:border-[color:color-mix(in_oklab,#fbbf24_68%,var(--line2))] hover:shadow-[0_16px_42px_-12px_rgba(245,158,11,0.5)]',
    shell: 'md:min-h-[300px] md:z-10',
    rankBadge:
      'border-[color:color-mix(in_oklab,#f59e0b_35%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_14%,var(--s1))] text-[#b45309] dark:text-[#fbbf24]',
    avatar:
      'border border-[color:color-mix(in_oklab,#f59e0b_28%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_10%,var(--s1))] text-[color:var(--t1)]',
    xpClass: 'text-[#b45309] dark:text-[#fbbf24]',
    innerWell:
      'border border-[color:color-mix(in_oklab,#f59e0b_18%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_6%,var(--s1))]',
    youBadge: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]',
    youRing: 'ring-2 ring-[color:var(--blue)]/25 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  2: {
    card:
      'border border-[color:color-mix(in_oklab,#94a3b8_55%,var(--line2))] bg-gradient-to-b from-[color:color-mix(in_oklab,#cbd5e1_22%,var(--s2))] to-[color:color-mix(in_oklab,#94a3b8_10%,var(--s2))] shadow-[0_12px_32px_-14px_rgba(148,163,184,0.35)] hover:border-[color:color-mix(in_oklab,#cbd5e1_70%,var(--line2))] hover:shadow-[0_16px_38px_-12px_rgba(148,163,184,0.42)]',
    shell: 'md:min-h-[272px]',
    rankBadge:
      'border-[color:color-mix(in_oklab,#94a3b8_40%,var(--line2))] bg-[color:color-mix(in_oklab,#cbd5e1_16%,var(--s1))] text-[#475569] dark:text-[#e2e8f0]',
    avatar:
      'border border-[color:color-mix(in_oklab,#94a3b8_32%,var(--line2))] bg-[color:color-mix(in_oklab,#cbd5e1_12%,var(--s1))] text-[color:var(--t1)]',
    xpClass: 'text-[color:var(--t1)]',
    innerWell:
      'border border-[color:color-mix(in_oklab,#94a3b8_22%,var(--line2))] bg-[color:color-mix(in_oklab,#cbd5e1_8%,var(--s1))]',
    youBadge: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]',
    youRing: 'ring-2 ring-[color:var(--blue)]/25 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
  3: {
    card:
      'border border-[color:color-mix(in_oklab,#ea580c_42%,var(--line2))] bg-gradient-to-b from-[color:color-mix(in_oklab,#ea580c_16%,var(--s2))] to-[color:color-mix(in_oklab,#ea580c_7%,var(--s2))] shadow-[0_12px_32px_-14px_rgba(234,88,12,0.32)] hover:border-[color:color-mix(in_oklab,#ea580c_58%,var(--line2))] hover:shadow-[0_16px_38px_-12px_rgba(234,88,12,0.38)]',
    shell: 'md:min-h-[260px]',
    rankBadge:
      'border-[color:color-mix(in_oklab,#ea580c_32%,var(--line2))] bg-[color:color-mix(in_oklab,#ea580c_12%,var(--s1))] text-[#c2410c] dark:text-[#fb923c]',
    avatar:
      'border border-[color:color-mix(in_oklab,#ea580c_26%,var(--line2))] bg-[color:color-mix(in_oklab,#ea580c_9%,var(--s1))] text-[color:var(--t1)]',
    xpClass: 'text-[#c2410c] dark:text-[#fb923c]',
    innerWell:
      'border border-[color:color-mix(in_oklab,#ea580c_18%,var(--line2))] bg-[color:color-mix(in_oklab,#ea580c_6%,var(--s1))]',
    youBadge: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]',
    youRing: 'ring-2 ring-[color:var(--blue)]/25 ring-offset-2 ring-offset-[color:var(--bg)]',
  },
} as const satisfies Record<
  1 | 2 | 3,
  {
    card: string
    shell: string
    rankBadge: string
    avatar: string
    xpClass: string
    innerWell: string
    youBadge: string
    youRing: string
  }
>
