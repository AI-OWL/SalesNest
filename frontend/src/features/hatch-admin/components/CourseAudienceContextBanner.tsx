'use client';

import { useSearchParams } from 'next/navigation';
import { Info } from 'lucide-react';

/**
 * Contextual tip when admin arrives from Hatch dashboard paths (?audience=…).
 */
export function CourseAudienceContextBanner() {
  const searchParams = useSearchParams();
  const audience = (searchParams.get('audience') || '').trim().toLowerCase();

  const copy =
    audience === 'new-hire'
      ? {
          title: 'New hire — full onboarding path',
          body: 'Structure a complete curriculum from day one. Reps progress through theory, then practice each milestone with the voice agent using that module’s context — with session-level reports like Training Hub.',
        }
      : audience === 'existing'
        ? {
            title: 'Experienced reps — targeted modules',
            body: 'Assign only the modules this team needs. Learners still get end-of-module voice practice with full module context, plus a dedicated session report.',
          }
        : audience === 'custom'
          ? {
              title: 'Custom theory module',
              body: 'Add or generate a focused module from your content or Company DNA. After the module, reps practice with the voice agent grounded in what they learned — then receive a full post-session report.',
            }
          : null;

  if (!copy) return null;

  return (
    <div
      className="flex gap-3 rounded-xl border border-sky-200/90 bg-sky-50/90 px-4 py-3 text-left dark:border-sky-900/50 dark:bg-sky-950/40"
      role="status"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-sky-950 dark:text-sky-100">{copy.title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-sky-900/85 dark:text-sky-200/90">
          {copy.body}
        </p>
      </div>
    </div>
  );
}
