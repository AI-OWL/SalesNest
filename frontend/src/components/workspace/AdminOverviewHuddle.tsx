'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { UserPlus } from '@phosphor-icons/react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Mic, Search } from 'lucide-react';
import { AssignHuddleDialog, type AssignTarget } from '@/components/overview/AssignHuddleDialog';
import {
  BLUE_TEXT,
  CARD_FOOT,
  CARD_HEAD,
  CardTitle,
  DIVIDER,
  EDGE,
  FOCUS_RING,
  PRIMARY_BTN,
  QUIET_BTN,
  ROW_HOVER,
  scoreTone,
  skillLook,
  TEXT_LINK,
  useHuddleToast,
  VIOLET,
} from '@/components/overview/huddleUi';
import { MorningHuddleCard } from '@/components/overview/MorningHuddleCard';
import { useMorningHuddle } from '@/components/overview/morningHuddleApi';
import { TeamFilter } from '@/components/overview/OverviewFilters';
import { presetRange, rangePhrase, rangeQuery, type OverviewRange } from '@/components/overview/overviewRange';
import { plural, repHref, type OverviewKpis, useOverviewKpis } from '@/components/workspace/AdminOverviewKpis';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { useAdminTeams } from '@/hooks/useAdminTeams';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

const TITLE = 'Where to focus training';
const ROW = 'flex h-full min-h-[56px] w-full items-center gap-3.5 px-4 py-2 text-left sm:px-5';
const TILE = 'flex shrink-0 items-center justify-center rounded-xl';

type Focus = OverviewKpis['skill_focus'];

function AssignDrillsLink({ quiet }: { quiet?: boolean }) {
  return (
    <Link href="/training" className={quiet ? QUIET_BTN : PRIMARY_BTN}>
      <Mic className="size-3.5" aria-hidden />
      Assign drills
    </Link>
  );
}

function NoReps({ customTeam }: { customTeam: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 py-8 text-center">
      <span className={cn(TILE, VIOLET, 'size-12')}>
        <UserPlus size={26} weight="duotone" aria-hidden />
      </span>
      <h4 className="mt-4 text-[15px] font-medium text-[color:var(--t1)]">No reps yet</h4>
      <p className="mb-4 mt-1 text-[13px] text-[color:var(--t3)]">Add reps to see their skills here.</p>
      <Link href={customTeam ? '/team?tab=teams' : '/team/invite'} className={PRIMARY_BTN}>
        {customTeam ? 'Manage teams' : 'Invite reps'}
      </Link>
    </div>
  );
}

type RepSkills = NonNullable<Focus['reps']>[number];

const BAR = 'flex min-h-[44px] items-center justify-between gap-3 px-4 py-1.5 text-[13px] text-[color:var(--t3)] sm:px-5';
const CHEVRON = (
  <ChevronRight
    className="size-4 shrink-0 text-[color:var(--t3)] transition-[color,transform] duration-150 group-hover:text-[color:var(--blue)] group-focus-visible:text-[color:var(--blue)] motion-safe:group-hover:translate-x-0.5"
    aria-hidden
  />
);

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0]!.slice(0, 2) : `${parts[0]![0]}${parts[1]![0]}`).toUpperCase();
}

function ViewSwitch({ view, count, onChange }: { view: 'team' | 'reps'; count: number; onChange: (v: 'team' | 'reps') => void }) {
  return (
    <div role="group" aria-label="View scores by" className="flex shrink-0 rounded-lg bg-[color:var(--s3)] p-0.5 dark:bg-[color:var(--s1)]">
      {([['team', 'Team'], ['reps', `Reps ${count}`]] as const).map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => onChange(id)}
          className={cn(
            'h-7 rounded-md px-2.5 text-[12.5px] font-medium tabular-nums transition-colors',
            FOCUS_RING,
            view === id
              ? cn('bg-[color:var(--s1)] shadow-sm ring-1 ring-[color:var(--bb)] dark:bg-[color:var(--s4)]', BLUE_TEXT)
              : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function RepList({ reps, target, onOpen }: { reps: RepSkills[]; target: number; onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const shown = reps.filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      {reps.length > 6 ? (
        <div className="relative px-4 pb-2 sm:px-5">
          <Search className="pointer-events-none absolute left-7 top-[9px] size-3.5 text-[color:var(--t3)] sm:left-8" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a rep"
            aria-label="Find a rep"
            className={cn('h-8 w-full rounded-lg border bg-transparent pl-8 pr-3 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]', EDGE, FOCUS_RING)}
          />
        </div>
      ) : null}
      <ul className={cn('max-h-[300px] flex-1 overflow-y-auto border-t', EDGE, DIVIDER)}>
        {shown.map((r) => {
          const tone = r.score == null ? null : scoreTone(r.score, target);
          const weakest = r.skills[0];
          return (
            <li key={r.user_id}>
              <button type="button" onClick={() => onOpen(r.user_id)} className={cn(ROW, ROW_HOVER)}>
                <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-[12px] font-medium', tone?.pill ?? 'bg-[color:var(--s4)] text-[color:var(--t2)]')}>
                  {initials(r.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-[color:var(--t1)]">{r.name}</span>
                  {weakest?.score != null ? (
                    <span className="block truncate text-[12.5px] text-[color:var(--t3)]">
                      {weakest.score < target ? `Focus: ${skillLook(weakest.key).label}` : 'All on target'}
                    </span>
                  ) : null}
                </span>
                {tone ? (
                  <span className={cn('shrink-0 text-[14px] font-medium tabular-nums', tone.text)}>
                    <span className="sr-only">Average </span>
                    {r.score}
                  </span>
                ) : (
                  <span className="shrink-0 text-[13px] text-[color:var(--t3)]">No score</span>
                )}
                {CHEVRON}
              </button>
            </li>
          );
        })}
        {!shown.length ? <li className="px-5 py-8 text-center text-[13px] text-[color:var(--t3)]">No reps found</li> : null}
      </ul>
    </>
  );
}

function SkillList({
  focus,
  phrase,
  assigned,
  onPick,
  switcher,
  header,
}: {
  focus: Pick<Focus, 'skills' | 'target'>;
  phrase: string;
  assigned: Set<string>;
  onPick?: (drillId: string) => void;
  switcher?: ReactNode;
  header?: ReactNode;
}) {
  const scored = focus.skills.filter((s) => s.score != null);
  const below = scored.filter((s) => s.score! < focus.target).length;

  return (
    <>
      <div className={BAR}>
        {header ??
          (!scored.length ? (
            <span className="min-w-0">
              No scores {phrase}.{onPick && !switcher ? ' Pick a skill to start.' : ''}
            </span>
          ) : (
            <span className="min-w-0">
              {below ? (
                <>
                  <span className="font-medium text-[color:var(--t1)]">
                    {below} of {scored.length}
                  </span>{' '}
                  below {focus.target}
                </>
              ) : (
                <span className={cn('font-medium', BLUE_TEXT)}>All on target</span>
              )}
            </span>
          ))}
        {switcher}
      </div>
      {/* Skills arrive weakest first, unscored last. */}
      <ul className={cn('flex flex-1 flex-col border-t', EDGE, DIVIDER)}>
        {focus.skills.map((skill) => {
          const { score } = skill;
          const { icon: Icon, tone: look, label } = skillLook(skill.key);
          const tone = score == null ? null : scoreTone(score, focus.target);
          const drillId = `drill:${skill.key}`;
          const done = assigned.has(drillId);
          const inner = (
            <>
              <span className={cn(TILE, look, 'size-9')}>
                <Icon size={20} weight="duotone" aria-hidden />
              </span>
              <span className={cn('min-w-0 text-[14px] font-medium text-[color:var(--t1)]', scored.length ? 'w-36 shrink-0' : 'flex-1 truncate')}>
                {label}
              </span>
              {scored.length ? (
                tone ? (
                  <>
                    <span aria-hidden className="relative hidden h-1.5 min-w-0 flex-1 rounded-full bg-[color:var(--s4)] min-[420px]:block">
                      <span
                        className={cn('block h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none', tone.bar)}
                        style={{ width: `${score}%` }}
                      />
                      <span className="absolute -inset-y-0.5 w-px bg-[color:var(--t2)] opacity-50" style={{ left: `${focus.target}%` }} />
                    </span>
                    <span className={cn('ml-auto w-8 shrink-0 text-right text-[14px] font-medium tabular-nums', tone.text)}>
                      {score}
                      <span className="sr-only"> out of 100, {tone.label}</span>
                    </span>
                  </>
                ) : (
                  <span className="flex-1 text-right text-[13px] text-[color:var(--t3)]">No score</span>
                )
              ) : null}
              {done ? (
                <span className={cn('inline-flex shrink-0 items-center gap-1 text-[13px]', BLUE_TEXT)}>
                  <Check className="size-4" aria-hidden />
                  <span className={scored.length ? 'sr-only' : undefined}>Assigned</span>
                </span>
              ) : onPick ? (
                <span className="flex shrink-0 items-center gap-0.5 text-[13px] text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)] group-focus-visible:text-[color:var(--blue)]">
                  <span className={scored.length ? 'sr-only' : undefined}>Practice</span>
                  <ChevronRight className="size-4 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" aria-hidden />
                </span>
              ) : null}
            </>
          );
          const hint = tone ? `${skill.label}: ${plural(skill.samples, 'scored session')}` : skill.label;
          return (
            <li key={skill.key} className="flex-1">
              {onPick ? (
                <button type="button" title={hint} onClick={() => onPick(drillId)} className={cn(ROW, ROW_HOVER)}>
                  {inner}
                </button>
              ) : (
                <div title={hint} className={ROW}>
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function AdminOverviewHuddle({
  teamId,
  range,
  onRangeChange,
}: {
  teamId: string | null;
  range: OverviewRange;
  onRangeChange: (range: OverviewRange) => void;
}) {
  const { teams, orgTeamId } = useAdminTeams();
  // The Role play page only lets admins assign scenarios.
  const canAssign = useAuthStore((s) => s.role === 'admin');
  const phrase = rangePhrase(range);
  const rangeQs = rangeQuery(range);
  const toast = useHuddleToast();
  const [target, setTarget] = useState<AssignTarget | null>(null);
  const pageTeam = teamId ?? orgTeamId;
  // The card follows the page filter until a different team is picked here.
  const [picked, setPicked] = useState<{ from: string; team: string } | null>(null);
  const focusTeam =
    picked && picked.from === pageTeam && teams.some((t) => t.id === picked.team) ? picked.team : pageTeam;
  const customTeam = focusTeam !== orgTeamId;
  const scope = customTeam ? focusTeam : null;
  const query = useOverviewKpis(scope, rangeQs);
  const huddle = useMorningHuddle(scope, rangeQs);
  const focus = query.data?.skill_focus;
  const hasScores = focus?.skills[0]?.score != null;
  const wider = presetRange('sixMonths');
  const [view, setView] = useState<'team' | 'reps'>('team');
  const [repId, setRepId] = useState<string | null>(null);
  const reps = focus?.reps ?? [];
  const rep = view === 'reps' ? reps.find((r) => r.user_id === repId) : undefined;
  const assigned = new Set(
    huddle.isPlaceholderData
      ? []
      : (huddle.data?.actions ?? []).flatMap((a) =>
          a.kind === 'drill' && (a.drill.already_assigned_today || (rep && a.drill.assigned_rep_ids?.includes(rep.user_id)))
            ? [a.drill.scenario_id]
            : [],
        ),
  );
  const switcher = reps.length ? (
    <ViewSwitch
      view={view}
      count={reps.length}
      onChange={(v) => {
        setView(v);
        setRepId(null);
      }}
    />
  ) : undefined;
  const pick =
    huddle.isError && !huddle.data
      ? undefined
      : (actionId: string) =>
          setTarget({
            actionId,
            teamId: scope,
            rep: rep && {
              id: rep.user_id,
              score: rep.skills.find((s) => `drill:${s.key}` === actionId)?.score ?? null,
            },
          });

  let body: ReactNode;
  const hasReps = (query.data?.floor_ready.total ?? 0) > 0;
  if (focus) {
    if (!hasReps) body = <NoReps customTeam={customTeam} />;
    else if (rep) {
      body = (
        <SkillList
          focus={{ skills: rep.skills, target: focus.target }}
          phrase={phrase}
          assigned={assigned}
          onPick={pick}
          header={
            <>
              <button
                type="button"
                autoFocus
                aria-label={`${rep.name}. Back to all reps`}
                onClick={() => setRepId(null)}
                className={cn('-ml-1.5 flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-[14px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]', FOCUS_RING)}
              >
                <ArrowLeft className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{rep.name}</span>
              </button>
              <span className="shrink-0 tabular-nums">
                {rep.score == null ? (
                  'No scores yet'
                ) : (
                  <>
                    Avg <span className={cn('font-medium', scoreTone(rep.score, focus.target).text)}>{rep.score}</span>
                  </>
                )}
              </span>
            </>
          }
        />
      );
    } else if (view === 'reps' && reps.length) {
      body = (
        <>
          <div className={BAR}>
            <span>{reps.some((r) => r.score != null) ? 'Lowest average first' : `No scores ${phrase}.`}</span>
            {switcher}
          </div>
          <RepList key={focusTeam} reps={reps} target={focus.target} onOpen={setRepId} />
        </>
      );
    } else {
      body = <SkillList focus={focus} phrase={phrase} assigned={assigned} onPick={pick} switcher={switcher} />;
    }
  } else if (query.isError) {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
        <p className="text-[13px] text-[color:var(--t2)]">Couldn&apos;t load this section.</p>
        <button type="button" className={QUIET_BTN} onClick={() => void query.refetch()}>
          Retry
        </button>
      </div>
    );
  } else {
    body = (
      <div aria-busy="true" aria-label={`Loading ${TITLE}`} className={DIVIDER}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={ROW}>
            <div className="sn-sk size-9 rounded-xl" />
            <div className="sn-sk h-3.5 w-1/2 rounded" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
      <section aria-label={TITLE} className={cn(REP_CARD_SURFACE, 'flex h-full flex-col')}>
        <div className={CARD_HEAD}>
          <CardTitle
            title={TITLE}
            info={`Average skill scores ${phrase} from practice and real calls, weakest first. A rep's number averages their scored skills. Red is under 50, amber is below the ${focus?.target ?? 80} target, and blue is on target.`}
          />
          <TeamFilter
            value={focusTeam}
            onChange={(team) => setPicked({ from: pageTeam, team })}
            label="Team for skill scores"
            className="h-8 min-h-8 max-w-[12rem] text-[13px]"
          />
        </div>
        <div
          aria-busy={query.isPlaceholderData}
          className={cn('flex flex-1 flex-col border-t transition-opacity', EDGE, query.isPlaceholderData && 'opacity-60')}
        >
          {body}
        </div>
        {hasReps ? (
          <div className={CARD_FOOT}>
            {rep ? (
              <Link href={repHref(rep.user_id)} className={TEXT_LINK}>
                View profile
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : hasScores ? (
              <Link href="/analytics?section=team&teamTab=skills" className={TEXT_LINK}>
                Skill analytics
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : range.start > wider.start ? (
              <button type="button" className={TEXT_LINK} onClick={() => onRangeChange(wider)}>
                Show last 6 months
              </button>
            ) : (
              <span />
            )}
            {canAssign ? <AssignDrillsLink quiet={hasScores} /> : null}
          </div>
        ) : null}
      </section>
      <MorningHuddleCard teamId={teamId} range={range} onAssign={setTarget} notify={toast.show} />
      <AssignHuddleDialog target={target} range={rangeQs} onClose={() => setTarget(null)} onDone={toast.show} />
      {toast.node}
    </div>
  );
}
