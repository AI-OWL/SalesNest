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

/** Card header: title left, optional right slot — aligns with Activity + Pulse. */
function WorkspaceCardHeader({ title }: { title: string }) {
  return (
    <header className="flex h-[46px] shrink-0 items-center border-b border-[color:var(--line)] px-5">
      <h2 className="text-sn-sm font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{title}</h2>
    </header>
  );
}

export function WorkspaceQuickActions() {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <section
        className="flex h-full min-h-[280px] flex-col overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] md:min-h-[300px]"
        aria-label="Quick actions"
      >
        <WorkspaceCardHeader title="Quick actions" />

        <button
          type="button"
          onClick={() => router.push('/library/new?audience=new_hire')}
          className="grid w-full min-h-0 cursor-pointer grid-cols-[28px_1fr_12px] items-center gap-3 border-b border-[color:var(--line)] px-5 py-3 text-left transition-[background-color] duration-150 hover:bg-[color:var(--s3)]"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-[color:var(--line)] bg-[color:var(--s3)]">
            <IconLines className="text-[color:var(--t2)]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sn-xs font-medium tracking-[-0.01em] text-[color:var(--t1)]">
              New hire onboarding
            </span>
            <span className="mt-0.5 block truncate text-sn-xs leading-snug text-[color:var(--t3)]">
              From day one · structured ramp
            </span>
          </span>
          <ChevronRight className="size-3 shrink-0 justify-self-end text-[color:var(--t3)]" strokeWidth={2} aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => router.push('/library?filter=experienced')}
          className="grid w-full min-h-0 cursor-pointer grid-cols-[28px_1fr_12px] items-center gap-3 border-b border-[color:var(--line)] px-5 py-3 text-left transition-[background-color] duration-150 hover:bg-[color:var(--s3)]"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-[color:var(--line)] bg-[color:var(--s3)]">
            <Target className="size-[13px] text-[color:var(--t2)]" strokeWidth={2} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sn-xs font-medium tracking-[-0.01em] text-[color:var(--t1)]">
              Experienced reps
            </span>
            <span className="mt-0.5 block truncate text-sn-xs leading-snug text-[color:var(--t3)]">
              Objections & competitive drills
            </span>
          </span>
          <ChevronRight className="size-3 shrink-0 justify-self-end text-[color:var(--t3)]" strokeWidth={2} aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="grid w-full min-h-0 flex-1 cursor-pointer grid-cols-[28px_1fr_12px] items-center gap-3 px-5 py-3 text-left transition-[background-color] duration-150 hover:bg-[color:var(--s3)]"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] border border-[color:var(--bb)] bg-[color:var(--bt)]">
            <Sparkles className="size-[13px] text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sn-xs font-medium tracking-[-0.01em] text-[color:var(--t1)]">
              Create custom module
            </span>
            <span className="mt-0.5 block truncate text-sn-xs leading-snug text-[color:var(--blue)]">
              Hatch · Company Information or wizard
            </span>
          </span>
          <ChevronRight className="size-3 shrink-0 justify-self-end text-[color:var(--t3)]" strokeWidth={2} aria-hidden />
        </button>
      </section>

      <CreateModuleModal open={modalOpen} onOpenChange={setModalOpen} entry={'dna' satisfies LabModalEntry} />
    </>
  );
}
