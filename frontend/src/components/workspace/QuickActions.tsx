'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, Sparkles, Target } from 'lucide-react';
import { CreateModuleModal } from '@/components/lab/CreateModuleModal';
import type { LabModalEntry } from '@/components/lab/LabHeader';

function IconLines({ className }: { className?: string }) {
  return (
    <svg className={className} width="13" height="13" viewBox="0 0 15 15" fill="none" aria-hidden>
      <rect x="1" y="3" width="10" height="2" rx="0.5" fill="currentColor" />
      <rect x="1" y="6.5" width="13" height="2" rx="0.5" fill="currentColor" />
      <rect x="1" y="10" width="7" height="2" rx="0.5" fill="currentColor" />
    </svg>
  );
}

function IconChevron({ className }: { className?: string }) {
  return <ChevronRight className={className} width={11} height={11} strokeWidth={2} aria-hidden />;
}

export function QuickActions() {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <section
        className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
        aria-label="Quick actions"
      >
        <div className="border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Quick actions</p>
          <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Start something</h2>
        </div>

        <div className="grid grid-cols-3">
          <button
            type="button"
            onClick={() => router.push('/library/new?audience=new_hire')}
            className="flex min-w-0 cursor-pointer items-center gap-3 px-[18px] py-3 text-left transition-[background-color] duration-150 hover:bg-[color:var(--s3)]"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-[color:var(--line)] bg-[color:var(--s3)]">
              <IconLines className="text-[color:var(--t2)]" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span className="text-[10px] font-medium uppercase leading-none tracking-[0.04em] text-[color:var(--t3)]">
                From day one
              </span>
              <span className="truncate text-[12px] font-medium text-[color:var(--t1)]">New hire onboarding</span>
              <span className="truncate text-[11px] text-[color:var(--t3)]">Structured ramp for new reps</span>
            </span>
            <IconChevron className="size-[11px] shrink-0 text-[color:var(--t3)]" />
          </button>

          <button
            type="button"
            onClick={() => router.push('/library?filter=experienced')}
            className="flex min-w-0 cursor-pointer items-center gap-3 px-[18px] py-3 text-left transition-[background-color] duration-150 hover:bg-[color:var(--s3)]"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-[color:var(--line)] bg-[color:var(--s3)]">
              <Target className="size-[13px] text-[color:var(--t2)]" strokeWidth={2} aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span className="text-[10px] font-medium uppercase leading-none tracking-[0.04em] text-[color:var(--t3)]">
                Targeted
              </span>
              <span className="truncate text-[12px] font-medium text-[color:var(--t1)]">Experienced reps</span>
              <span className="truncate text-[11px] text-[color:var(--t3)]">Objections and competitive drills</span>
            </span>
            <IconChevron className="size-[11px] shrink-0 text-[color:var(--t3)]" />
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex min-w-0 cursor-pointer items-center gap-3 px-[18px] py-3 text-left transition-[background-color] duration-150 hover:bg-[color:var(--s3)]"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-[color:var(--bb)] bg-[color:var(--bt)]">
              <Sparkles className="size-[13px] text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span className="text-[10px] font-medium uppercase leading-none tracking-[0.04em] text-[color:var(--blue)]">
                Hatch-generated
              </span>
              <span className="truncate text-[12px] font-medium text-[color:var(--t1)]">Create custom module</span>
              <span className="truncate text-[11px] text-[color:var(--t3)]">From Company DNA or a wizard</span>
            </span>
            <IconChevron className="size-[11px] shrink-0 text-[color:var(--t3)]" />
          </button>
        </div>
      </section>

      <CreateModuleModal open={modalOpen} onOpenChange={setModalOpen} entry={'dna' satisfies LabModalEntry} />
    </>
  );
}
