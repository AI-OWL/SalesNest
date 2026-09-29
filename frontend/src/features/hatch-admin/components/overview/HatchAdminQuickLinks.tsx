'use client';

import Link from 'next/link';
import { ArrowUpRight, ClipboardList, Settings, Sparkles, Users } from 'lucide-react';

const LINKS = [
  {
    href: '/hatch/admin/team',
    label: 'Team roster',
    hint: 'Seats & invites',
    icon: Users,
  },
  {
    href: '/hatch/admin/progress',
    label: 'Rep progress',
    hint: 'Module by module',
    icon: ClipboardList,
  },
  {
    href: '/hatch/admin/company-dna',
    label: 'Company Information',
    hint: 'Buyer & pitch context',
    icon: Sparkles,
  },
  {
    href: '/hatch/admin/settings',
    label: 'Hatch settings',
    hint: 'Thresholds & rules',
    icon: Settings,
  },
] as const;

export function HatchAdminQuickLinks() {
  return (
    <div className="rounded-2xl border border-nestBorder bg-nestCard p-6">
      <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Shortcuts</h2>
      <p className="mt-1 text-xs text-zinc-500">Jump to the most used admin areas</p>
      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {LINKS.map(({ href, label, hint, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-nestBg/40 px-3 py-3 transition-colors duration-150 hover:border-nestAccent/30 hover:bg-white/[0.02]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-nestAccent/10 text-nestAccent">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-zinc-100">{label}</span>
                  <span className="block truncate text-sn-xs text-zinc-500">{hint}</span>
                </span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-600 transition-colors group-hover:text-nestAccent" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
