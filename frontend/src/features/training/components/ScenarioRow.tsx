'use client';

import { Check, Clock, MoreHorizontal, Pencil, Play, Sparkles, Trash2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FOCUS_RING, PRIMARY_BTN, QUIET_BTN, VIOLET } from '@/components/overview/huddleUi';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { GREEN, INK, joined, MUTED, Pill, SURFACE } from '@/features/call-review/ui';
import type { AdminAssignedScenarioRow } from '@/features/hatch-admin/api';
import type { PlaygroundScenario } from '@/features/playground/api';
import { memberInitials } from '@/features/team/teamRoster';
import { cn, noHyphens } from '@/lib/utils';
import { trainingDiscKey } from '../trainingHubUi';

const DIFFICULTY: Record<string, { label: string; tone: string }> = {
  easy: { label: 'Easy', tone: GREEN },
  medium: { label: 'Medium', tone: OVERVIEW_PILL.blue },
  hard: { label: 'Hard', tone: OVERVIEW_PILL.amber },
  hardcore: { label: 'Hardcore', tone: OVERVIEW_PILL.red },
};
const DISC = { D: 'Dominant', I: 'Influential', S: 'Steady', C: 'Conscientious' } as const;
const ORIGIN: Record<string, string> = {
  call: 'Generated from a real call',
  drill: 'Generated for morning huddle',
  unit: 'Generated from inventory',
};

export type ScenarioRowItem = {
  scenario: PlaygroundScenario;
  category: string | null;
  /** Set for scenarios the admin owns. */
  team?: AdminAssignedScenarioRow;
};

export function ScenarioRow({
  item: { scenario: s, category, team },
  onOpen,
  onAssign,
  onRemove,
  onEdit,
}: {
  item: ScenarioRowItem;
  onOpen: (s: PlaygroundScenario) => void;
  onAssign?: (s: PlaygroundScenario) => void;
  onRemove?: (s: PlaygroundScenario) => void;
  /** Replaces Remove for bots managed in the bot editor. */
  onEdit?: (s: PlaygroundScenario) => void;
}) {
  const title = noHyphens(s.title);
  const level = DIFFICULTY[(s.difficulty || '').toLowerCase()];
  const origin = team?.generated_from ? ORIGIN[team.generated_from] : null;
  const disc = trainingDiscKey(s.persona_disc_type);
  const people = team?.assignees ?? [];
  const names = people.map((p) => p.full_name || p.email || 'Rep');
  const done = people.filter((p) => p.completed).length;
  const minutes = s.estimated_duration_minutes;

  return (
    <li
      className={cn(
        SURFACE,
        'relative gap-3 p-4 transition-colors hover:border-[color:var(--bb)] sm:px-5 md:flex-row md:items-center md:gap-5',
        origin && 'border-[color:var(--bb)]',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {category ? <Pill>{category}</Pill> : null}
          {level ? <Pill tone={level.tone}>{level.label}</Pill> : null}
          {origin ? (
            <Pill tone={VIOLET}>
              <Sparkles className="size-3" aria-hidden />
              {origin}
            </Pill>
          ) : null}
          {team?.overdue ? <Pill tone={OVERVIEW_PILL.red}>Overdue</Pill> : null}
          {!team && !onAssign && s.source === 'assigned' && !s.completed ? <Pill tone={OVERVIEW_PILL.blue}>Assigned to you</Pill> : null}
          {s.completed && !onAssign ? (
            <Pill tone={GREEN}>
              <Check className="size-3" aria-hidden />
              {typeof s.best_score === 'number' ? `Done · ${Math.round(s.best_score)}` : 'Done'}
            </Pill>
          ) : null}
          {minutes ? (
            <span className={cn('ml-1 inline-flex items-center gap-1 text-[12px] tabular-nums', MUTED)}>
              <Clock className="size-3" aria-hidden />
              {minutes} min
            </span>
          ) : null}
        </div>
        <h3 className={cn('mt-2 text-[14px] font-medium leading-snug', INK)}>
          {/* The stretched button makes the whole card open the setup drawer. */}
          <button
            type="button"
            onClick={() => onOpen(s)}
            className="text-left after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[color:var(--blue)]"
          >
            {title}
          </button>
        </h3>
        <p className={cn('mt-1 line-clamp-2 text-[13px] leading-relaxed', MUTED)}>
          {joined(s.persona_name !== 'Unknown' && s.persona_name, disc && DISC[disc], noHyphens(s.description))}
        </p>
      </div>

      <div className="relative z-[1] flex shrink-0 flex-wrap items-center gap-2 self-start md:self-center">
        {people.length ? (
          <div className="mr-1 flex items-center gap-2" title={names.join(', ')}>
            <div className="flex -space-x-1.5" aria-hidden>
              {names.slice(0, 3).map((n, i) => (
                <span
                  key={people[i]!.user_id}
                  className="flex size-7 items-center justify-center rounded-full bg-[color:var(--s4)] text-[10px] font-semibold text-[color:var(--t1)] ring-2 ring-[color:var(--s2)]"
                >
                  {memberInitials(n)}
                </span>
              ))}
              {names.length > 3 ? (
                <span className="flex size-7 items-center justify-center rounded-full bg-[color:var(--s4)] text-[10px] font-semibold text-[color:var(--t1)] ring-2 ring-[color:var(--s2)]">
                  +{names.length - 3}
                </span>
              ) : null}
            </div>
            <span className={cn('text-[12px] tabular-nums', MUTED)}>
              <span className="sr-only">Assigned to {names.join(', ')}. </span>
              {done}/{people.length} done
            </span>
          </div>
        ) : null}
        {onAssign ? (
          <button type="button" className={QUIET_BTN} aria-label={`Assign ${title}`} onClick={() => onAssign(s)}>
            Assign
          </button>
        ) : null}
        <button type="button" className={PRIMARY_BTN} aria-label={`Practice ${title}`} onClick={() => onOpen(s)}>
          <Play className="size-3.5 fill-current" aria-hidden />
          Practice
        </button>
        {(onRemove && team) || onEdit ? (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              aria-label={`More options for ${title}`}
              className={cn('inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]', MUTED, FOCUS_RING)}
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36 border-[color:var(--line2)] bg-[color:var(--s2)]">
              {onEdit ? (
                <DropdownMenuItem onSelect={() => onEdit(s)}>
                  <Pencil aria-hidden />
                  Edit
                </DropdownMenuItem>
              ) : onRemove ? (
                <DropdownMenuItem variant="destructive" onSelect={() => onRemove(s)}>
                  <Trash2 aria-hidden />
                  Remove
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : onRemove ? (
          <span className="hidden w-8 md:block" aria-hidden />
        ) : null}
      </div>
    </li>
  );
}
