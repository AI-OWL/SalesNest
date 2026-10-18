'use client';

import { Fragment, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  A_FOCUS,
  ToneChip,
  TrendSparkline,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  formatPracticeDate,
  type VoiceTrajectory,
} from '@/lib/analytics/voiceAnalyticsDerived';
import {
  trajStroke,
  type VoiceSkillCommand,
} from '@/lib/analytics/voiceCoachingCommand';
import { cn } from '@/lib/utils';

type Props = {
  skills: VoiceSkillCommand[];
  onRepClick?: (userId: string) => void;
};

/** Spec: red <60, amber 60–69, green 70+. */
function gapScoreTone(score: number | null): AnalyticsTone {
  if (score == null) return 'neutral';
  if (score < 60) return 'red';
  if (score < 70) return 'amber';
  return 'green';
}

function shortAction(skill: VoiceSkillCommand): string {
  const a = skill.recommendedAction.toLowerCase();
  if (skill.volumeKind === 'unpracticed' || a.includes('assign')) return 'Assign drills';
  if (a.includes('review') && a.includes('content')) return 'Review content';
  if (a.includes('focus coaching')) return 'Focus coaching';
  if (a.includes('improving') || a.includes('momentum')) return 'Keep momentum';
  if (a.includes('schedule')) return 'Schedule 1:1';
  return 'Reinforce';
}

function trajHint(t: VoiceTrajectory, delta: number | null): string {
  if (t === 'improving') return delta != null ? `+${delta}` : 'Up';
  if (t === 'declining') return delta != null ? `${delta}` : 'Down';
  if (t === 'flat') return 'Flat';
  return '';
}

export function VoiceSkillHeatmapPanel({ skills, onRepClick }: Props) {
  const [openSkill, setOpenSkill] = useState<string | null>(null);
  const rows = skills.slice(0, 10);

  if (rows.length === 0) {
    return (
      <AdminBlock
        title="Skill gaps"
        subtitle="Worst skills first — tap a row for who scored what."
        className="h-full"
      >
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col justify-center overflow-hidden rounded-[12px] px-4 py-5',
            'border border-[color:var(--line2)]',
            'bg-[color:var(--s3)]',
          )}
        >
          <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
            No skill samples yet. After scored practice, gaps and actions appear here.
          </p>
        </div>
      </AdminBlock>
    );
  }

  return (
    <AdminBlock
      title="Skill gaps"
      subtitle="Worst first — expand a row for reps. Do next is in Action."
      className="h-full"
    >
      <div
        className={cn(
          'min-h-0 flex-1 overflow-hidden rounded-[12px]',
          'border border-[color:var(--line2)]',
          'bg-[color:var(--s3)]',
        )}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left">
            <thead
              className={cn(
                'border-b',
                'border-[color:var(--line2)]',
                'bg-[color:color-mix(in_oklab,var(--s2)_72%,var(--s3))]',
              )}
            >
              <tr>
                {(
                  [
                    { label: 'Skill', align: 'left' },
                    { label: 'Score', align: 'right' },
                    { label: 'Trend', align: 'right' },
                    { label: 'Sessions', align: 'right' },
                    { label: 'Below 60', align: 'right' },
                    { label: 'Action', align: 'left' },
                  ] as const
                ).map((col) => (
                  <th
                    key={col.label}
                    scope="col"
                    className={cn(
                      'h-8 px-3 text-sn-xs font-medium tracking-[0.02em] text-[color:var(--t2)]',
                      col.align === 'right' && 'text-right',
                    )}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((skill) => {
                const open = openSkill === skill.label;
                const unpracticed = skill.volumeKind === 'unpracticed';
                return (
                  <Fragment key={skill.label}>
                    <tr
                      tabIndex={0}
                      aria-expanded={open}
                      onClick={() => setOpenSkill(open ? null : skill.label)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setOpenSkill(open ? null : skill.label);
                        }
                      }}
                      className={cn(
                        'cursor-pointer border-b border-[color:var(--line)]',
                        'transition-colors hover:bg-[color:color-mix(in_oklab,var(--s2)_55%,transparent)]',
                        open && 'bg-[color:var(--bt)]/25',
                        A_FOCUS,
                      )}
                    >
                      <td className="px-3 py-2 align-middle">
                        <span className="inline-flex items-center gap-1.5">
                          <ChevronDown
                            className={cn(
                              'size-3.5 shrink-0 text-[color:var(--t3)] transition-transform',
                              open && 'rotate-180',
                            )}
                            aria-hidden
                          />
                          <span className="text-sn-sm font-semibold text-[color:var(--t1)]">
                            {skill.label}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right align-middle">
                        {unpracticed ? (
                          <AdminPill tone="neutral">0</AdminPill>
                        ) : (
                          <ToneChip
                            tone={gapScoreTone(skill.avgScore)}
                            className="tabular-nums"
                          >
                            {skill.avgScore == null
                              ? ADMIN_EMPTY
                              : Math.round(skill.avgScore)}
                          </ToneChip>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right align-middle">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <TrendSparkline
                            values={skill.trendValues}
                            stroke={trajStroke(skill.trajectory)}
                          />
                          <span
                            className={cn(
                              'text-sn-xs font-medium tabular-nums',
                              skill.trajectory === 'improving' && 'text-[color:var(--g)]',
                              skill.trajectory === 'declining' && 'text-[color:var(--r)]',
                              skill.trajectory !== 'improving' &&
                                skill.trajectory !== 'declining' &&
                                'text-[color:var(--t3)]',
                            )}
                          >
                            {trajHint(skill.trajectory, skill.scoreDelta) || '0'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right align-middle text-sn-sm font-medium tabular-nums text-[color:var(--t1)]">
                        {skill.sessionCount}
                      </td>
                      <td className="px-3 py-2 text-right align-middle">
                        {skill.weakRepCount > 0 ? (
                          <AdminPill tone="red">
                            <span className="tabular-nums">{skill.weakRepCount}</span>
                          </AdminPill>
                        ) : (
                          <span className="text-sn-sm tabular-nums text-[color:var(--t3)]">
                            0
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 align-middle text-sn-xs font-medium text-[color:var(--blue)]">
                        {shortAction(skill)}
                      </td>
                    </tr>
                    {open ? (
                      <tr className="border-b border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s2)_40%,var(--s3))]">
                        <td colSpan={6} className="px-3 py-2">
                          <p className="mb-1.5 text-sn-xs leading-snug text-[color:var(--t2)]">
                            <span className="font-semibold text-[color:var(--blue)]">
                              Do next ·{' '}
                            </span>
                            {skill.recommendedAction}
                          </p>
                          {skill.reps.length === 0 ? (
                            <p className="text-sn-xs text-[color:var(--t2)]">
                              No scored reps — assign practice so scores appear.
                            </p>
                          ) : skill.scoredRepCount === 1 && skill.reps[0] ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRepClick?.(skill.reps[0]!.userId);
                              }}
                              className={cn(
                                'flex w-full max-w-md items-center justify-between gap-3 rounded-[8px] px-2 py-1 text-left hover:bg-[color:var(--s2)]/60',
                                A_FOCUS,
                              )}
                            >
                              <span
                                className="min-w-0 text-sn-xs leading-snug text-[color:var(--t1)] [overflow-wrap:anywhere]"
                                title={skill.reps[0].name}
                              >
                                Only {skill.reps[0].name} has practiced
                                {skill.reps[0].lastPracticedAt
                                  ? ` · ${formatPracticeDate(skill.reps[0].lastPracticedAt)}`
                                  : ''}
                              </span>
                              <ToneChip
                                tone={gapScoreTone(skill.reps[0].score)}
                                className="tabular-nums"
                              >
                                {skill.reps[0].score == null
                                  ? ADMIN_EMPTY
                                  : Math.round(skill.reps[0].score)}
                              </ToneChip>
                            </button>
                          ) : (
                            <ul className="space-y-0.5">
                              {skill.reps.slice(0, 5).map((rep) => (
                                <li key={rep.userId}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onRepClick?.(rep.userId);
                                    }}
                                    className={cn(
                                      'flex w-full max-w-lg items-center justify-between gap-3 rounded-[8px] px-2 py-0.5 text-left hover:bg-[color:var(--s2)]/60',
                                      A_FOCUS,
                                    )}
                                  >
                                    <span
                                      className="min-w-0 flex-1 text-sn-xs leading-snug text-[color:var(--t1)] [overflow-wrap:anywhere]"
                                      title={rep.name}
                                    >
                                      {rep.name}
                                      <span className="text-[color:var(--t3)]">
                                        {rep.lastPracticedAt
                                          ? ` · ${formatPracticeDate(rep.lastPracticedAt)}`
                                          : ''}
                                      </span>
                                    </span>
                                    <ToneChip
                                      tone={gapScoreTone(rep.score)}
                                      className="tabular-nums"
                                    >
                                      {rep.score == null
                                        ? ADMIN_EMPTY
                                        : Math.round(rep.score)}
                                    </ToneChip>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AdminBlock>
  );
}
