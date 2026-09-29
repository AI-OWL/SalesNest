'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, Sparkles, Dna } from 'lucide-react';
import { HATCH_COMMAND_DEEP_TILE_CLASS, HATCH_COMMAND_LIGHT_PANEL_CLASS } from '@/components/hatch/hatchUiTokens';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type QuickCourseCreateProps = {
  company_dna_ready: boolean;
  /** Merges with default command-center panel tokens (e.g. softer borders). */
  panelClassName?: string;
};

export function QuickCourseCreate({ company_dna_ready, panelClassName }: QuickCourseCreateProps) {
  const router = useRouter();

  return (
    <section className={cn('module-editor-surface', HATCH_COMMAND_LIGHT_PANEL_CLASS, 'sm:p-8', panelClassName)}>
      <p className="text-sn-xs font-bold uppercase tracking-[0.2em] text-[color:var(--t2)]">Course builder</p>
      <h2 className="mt-1 text-xl font-bold tracking-tight text-[color:var(--t1)]">Create a lesson</h2>
      {company_dna_ready ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className={HATCH_COMMAND_DEEP_TILE_CLASS}>
            <div className="flex items-center gap-2 text-nestAccent">
              <Sparkles className="h-5 w-5 shrink-0" aria-hidden />
              <span className="text-sm font-bold text-[color:var(--t1)]">Hatch Course Wizard</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[color:var(--t2)]">
              Answer three prompts — SalesNest generates the full course structure for you.
            </p>
            <Button className="mt-4 rounded-xl shadow-btn-3d" onClick={() => router.push('/hatch/admin/course/create?mode=wizard')}>
              Start wizard →
            </Button>
          </div>
          <div className={HATCH_COMMAND_DEEP_TILE_CLASS}>
            <div className="flex items-center gap-2 text-nestAccent">
              <Dna className="h-5 w-5 shrink-0" aria-hidden />
              <span className="text-sm font-bold text-[color:var(--t1)]">From Company Information</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[color:var(--t2)]">
              Auto-generate from your saved company profile — skip the interview
            </p>
            <Button variant="secondary" className="mt-4 rounded-xl" onClick={() => router.push('/hatch/admin/course/create?mode=dna')}>
              Generate now →
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-nestAccent/15 text-nestAccent">
            <AlertTriangle className="h-6 w-6" aria-hidden />
          </span>
          <p className="mt-4 text-lg font-semibold text-[color:var(--t1)]">Set up Company Information first</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[color:var(--t2)]">
            Company Information powers Hatch course generation. Add your products, positioning and buyer context first.
          </p>
          <Button className="mt-6 rounded-xl shadow-btn-3d" onClick={() => router.push('/hatch/admin/company-dna')}>
            Set up Company Information →
          </Button>
        </div>
      )}
    </section>
  );
}
