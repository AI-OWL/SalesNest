'use client';

import { MessageSquareQuote } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';

const SURFACE = ENTERPRISE_SURFACE_PANEL;

export type ManagerNote = {
  name: string;
  initials: string;
  role: string;
  company: string;
  note: string;
};

export function HatchCourseManagerNote({ manager }: { manager: ManagerNote }) {
  return (
    <aside
      aria-label="Message from your manager"
      className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}
    >
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
          <MessageSquareQuote className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              From your manager
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span
                className={cn(
                  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
                  'bg-[color:var(--blue)]/12 text-[color:var(--blue)]',
                )}
                aria-hidden
              >
                {manager.initials}
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">{manager.name}</p>
                <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                  {manager.role} · {manager.company}
                </p>
              </div>
            </div>
          </div>
          <blockquote className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/90 px-4 py-3.5 text-[13.5px] italic leading-relaxed text-[color:var(--t2)]">
            &ldquo;{manager.note}&rdquo;
          </blockquote>
        </div>
      </div>
    </aside>
  );
}
