'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BadgeDollarSign,
  BookmarkPlus,
  Building2,
  Bus,
  Car,
  Check,
  CircleDashed,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  Folder,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  Lightbulb,
  Link2,
  Loader2,
  Mail,
  MapPin,
  MessageCircleWarning,
  MessageSquareText,
  Mic,
  PhoneCall,
  Receipt,
  ShoppingBag,
  Tag,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trees,
  TrendingUp,
  Trophy,
  UserPlus,
  UserRound,
  Users,
  Voicemail,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  NOT_VERIFIED,
  type BriefOutreach,
  type DeskFact,
  type FactOrigin,
  type ItemSource,
  type OrganizedTurn,
  type PracticeRun,
  type SourcePull,
} from '@/features/open-house/desk/model';

export const DOMAIN_ICONS: Record<string, LucideIcon | undefined> = {
  Automobile: Car,
  'Real estate': Home,
  Software: Laptop,
  'Financial services': Landmark,
  Healthcare: HeartPulse,
  Recruiting: Users,
};

const FACT_ICONS: Record<string, LucideIcon> = {
  subject: Tag,
  source_link: Link2,
  price: BadgeDollarSign,
  availability: CircleDashed,
  terms: Receipt,
  condition: Wrench,
  customer_need: UserRound,
  objection: MessageCircleWarning,
};

const INSIGHT_ICONS: { match: RegExp; icon: LucideIcon }[] = [
  { match: /school|education/i, icon: GraduationCap },
  { match: /transit|commute|transport|traffic/i, icon: Bus },
  { match: /shop|retail|dining|restaurant/i, icon: ShoppingBag },
  { match: /park|outdoor|nature|recreation/i, icon: Trees },
  { match: /employ|job|business|office/i, icon: Building2 },
  { match: /market|price|trend|demand/i, icon: TrendingUp },
  { match: /compet|alternative|rival/i, icon: Target },
  { match: /nearby|area|neighbo|location/i, icon: MapPin },
];

const ORIGIN_STYLE: Record<FactOrigin | 'running', { text: string; chip: string; label: string }> = {
  you: { text: 'text-[color:var(--blue)]', chip: 'bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-[color:var(--blue)]', label: 'Your note' },
  page: { text: 'text-emerald-500', chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', label: 'Page' },
  web: { text: 'text-[color:var(--amber)]', chip: 'bg-[color:color-mix(in_oklab,var(--amber)_18%,transparent)] text-[color:var(--amber)]', label: 'Public web' },
  model: { text: 'text-violet-500', chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-300', label: 'AI' },
  file: { text: 'text-sky-500', chip: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', label: 'File' },
  missing: { text: 'text-[color:var(--t3)]', chip: 'bg-[var(--s2)] text-[color:var(--t3)]', label: 'Not verified' },
  running: { text: 'text-[color:var(--t2)]', chip: 'bg-[var(--s2)] text-[color:var(--t2)]', label: 'Working' },
};

const CARD = 'rounded-2xl bg-[var(--s1)] p-5 ring-1 ring-[color:var(--line)]';

export type BriefBusy = 'practice' | 'save' | 'assign' | null;

export type BriefActions = {
  canAssign: boolean;
  /** Any desk action is running, on this brief or another one. */
  disabled: boolean;
  busy: BriefBusy;
  practicingFocus: string | null;
  savedHubPath: string | null;
  onPractice: (focus?: string) => void;
  onSave: () => void;
  onAssign: () => void;
};

export function DeskBriefView({
  turn,
  selected,
  onSelect,
  runs,
  actions,
}: {
  turn: OrganizedTurn;
  selected: boolean;
  onSelect: () => void;
  runs: PracticeRun[];
  actions: BriefActions;
}) {
  const DomainIcon = DOMAIN_ICONS[turn.domain];
  return (
    <div className={cn('flex flex-col gap-6', !selected && 'opacity-80')} onClick={onSelect}>
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl bg-[var(--s1)] px-4 py-3 text-sm leading-relaxed">
          <p className="whitespace-pre-wrap">{turn.prompt || 'Link only'}</p>
          {turn.sourceUrl ? (
            <p className="mt-2 flex items-center gap-1.5 break-all text-xs text-[color:var(--t3)]">
              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {turn.sourceUrl}
            </p>
          ) : null}
        </div>
      </div>

      <PullRow pulls={turn.pulls ?? []} />

      {turn.pending ? (
        <BriefSkeleton />
      ) : (
        <>
          <section className={cn(CARD, 'p-6')}>
            {DomainIcon ? (
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--s2)] px-2.5 py-1 text-xs text-[color:var(--t2)]">
                <DomainIcon className="h-3.5 w-3.5" aria-hidden />
                {turn.domain}
              </p>
            ) : null}
            <h3 className="text-xl font-semibold leading-snug">{turn.title}</h3>
            <p className="mt-3 text-[15px] leading-7 text-[color:var(--t1)]">{turn.overview}</p>
            {turn.coaching ? (
              <p className="mt-3 text-sm leading-6 text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t1)]">How to run the call. </span>
                {turn.coaching}
              </p>
            ) : null}
            <BriefActionsBar actions={actions} />
            {turn.aiStatus === 'unavailable' ? (
              <p className="mt-3 text-xs text-[color:var(--t3)]">
                The AI did not respond, so this shows only your note and the pages that opened. Send again to retry.
              </p>
            ) : null}
          </section>

          {turn.facts.length ? (
            <Section icon={ClipboardList} title="At a glance">
              <FactGrid facts={turn.facts} />
            </Section>
          ) : null}

          {(turn.pros?.length || turn.cons?.length) ? (
            <div className="grid gap-4 md:grid-cols-2">
              <PointsCard tone="pro" title="Why buyers want it" items={turn.pros ?? []} />
              <PointsCard tone="con" title="Drawbacks and how to handle them" items={turn.cons ?? []} />
            </div>
          ) : null}

          {turn.insights?.length ? (
            <Section icon={MapPin} title="Area and market">
              <div className="grid gap-3 sm:grid-cols-2">
                {turn.insights.map((item) => {
                  const Icon = INSIGHT_ICONS.find((entry) => entry.match.test(`${item.category} ${item.title}`))?.icon ?? Lightbulb;
                  return (
                    <div key={`${item.category}-${item.title}`} className="rounded-xl bg-[var(--bg)] p-4">
                      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">
                        <Icon className="h-3.5 w-3.5" aria-hidden />
                        {item.category}
                      </p>
                      <p className="mt-2 text-sm font-medium leading-snug">{item.title}</p>
                      {item.detail ? <p className="mt-1 text-sm leading-6 text-[color:var(--t2)]">{item.detail}</p> : null}
                      <SourceBadge source={item.source} site={item.site} />
                    </div>
                  );
                })}
              </div>
            </Section>
          ) : null}

          {turn.audiences?.length ? (
            <Section icon={Users} title="Who it is for" note="Described by need, never by who someone is.">
              <div className="grid gap-3 sm:grid-cols-2">
                {turn.audiences.map((item) => (
                  <div key={item.segment} className="rounded-xl bg-[var(--bg)] p-4">
                    <p className="text-sm font-medium">{item.segment}</p>
                    {item.why ? <p className="mt-1 text-sm leading-6 text-[color:var(--t2)]">{item.why}</p> : null}
                    {item.pitch ? (
                      <p className="mt-3 border-l-2 border-[color:var(--blue)] pl-3 text-sm italic leading-6">
                        “{item.pitch}”
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </Section>
          ) : null}

          {turn.outreach ? <OutreachCard outreach={turn.outreach} /> : null}

          {turn.objections?.length ? (
            <Section icon={MessageCircleWarning} title="Objection prep" note="Read each answer out loud, then practice it on a call.">
              <div className="flex flex-col gap-3">
                {turn.objections.map((item) => (
                  <ObjectionCard
                    key={item.question}
                    question={item.question}
                    why={item.why}
                    answer={item.answer}
                    source={item.source}
                    busy={actions.busy === 'practice' && actions.practicingFocus === item.question}
                    disabled={actions.disabled}
                    onPractice={() => actions.onPractice(item.question)}
                  />
                ))}
              </div>
            </Section>
          ) : null}

          {turn.questions.length ? (
            <Section icon={CircleDashed} title="Confirm before you call">
              <ul className="flex flex-col gap-2">
                {turn.questions.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm leading-6">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--amber)]" aria-hidden />
                    <span>
                      {item}
                      <span className="ml-2 text-xs text-[color:var(--t3)]">{NOT_VERIFIED}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {runs.length ? (
            <Section icon={Trophy} title="Your practice calls">
              <div className="flex flex-col gap-3">
                {runs.map((run) => (
                  <PracticeRunCard key={run.sessionId} run={run} />
                ))}
              </div>
            </Section>
          ) : null}

          {turn.sources?.length ? <SourcesCard sources={turn.sources} /> : null}
        </>
      )}
    </div>
  );
}

function BriefActionsBar({ actions }: { actions: BriefActions }) {
  const practicing = actions.busy === 'practice' && !actions.practicingFocus;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        disabled={actions.disabled}
        onClick={() => actions.onPractice()}
        className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--blue)] px-4 text-sm font-medium text-white disabled:opacity-50"
      >
        {practicing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Mic className="h-4 w-4" aria-hidden />}
        {practicing ? 'Setting up the call…' : 'Practice this call'}
      </button>
      {actions.savedHubPath ? (
        <Link
          href={actions.savedHubPath}
          className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm text-[color:var(--t1)] ring-1 ring-[color:var(--line)] hover:bg-[var(--s2)]"
        >
          <Check className="h-4 w-4 text-emerald-500" aria-hidden />
          Saved to Training Hub
          <ArrowUpRight className="h-3.5 w-3.5 text-[color:var(--t3)]" aria-hidden />
        </Link>
      ) : (
        <button
          type="button"
          disabled={actions.disabled}
          onClick={actions.onSave}
          className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm ring-1 ring-[color:var(--line)] hover:bg-[var(--s2)] disabled:opacity-50"
        >
          {actions.busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <BookmarkPlus className="h-4 w-4" aria-hidden />}
          Save as scenario
        </button>
      )}
      {actions.canAssign ? (
        <button
          type="button"
          disabled={actions.disabled}
          onClick={actions.onAssign}
          className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm ring-1 ring-[color:var(--line)] hover:bg-[var(--s2)] disabled:opacity-50"
        >
          {actions.busy === 'assign' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
          Assign to reps
        </button>
      ) : null}
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  note,
  children,
}: {
  icon: LucideIcon;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className={CARD}>
      <h4 className="flex items-center gap-2 text-base font-semibold">
        <Icon className="h-4 w-4 text-[color:var(--t3)]" aria-hidden />
        {title}
      </h4>
      {note ? <p className="mt-1 text-xs text-[color:var(--t3)]">{note}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const SOURCE_LABEL: Record<ItemSource, string> = {
  you: 'Your note',
  file: 'Your file',
  page: 'Listing page',
  web: 'Public web',
  ai: 'AI insight · verify before quoting',
};

function SourceBadge({ source, site }: { source: ItemSource; site?: string }) {
  const label = source === 'web' && site ? site : SOURCE_LABEL[source];
  return (
    <p
      className={cn(
        'mt-2 text-[11px]',
        source === 'ai' ? 'text-[color:var(--t3)]' : source === 'web' ? 'text-[color:var(--amber)]' : 'text-[color:var(--blue)]',
      )}
    >
      {label}
    </p>
  );
}

function PointsCard({
  tone,
  title,
  items,
}: {
  tone: 'pro' | 'con';
  title: string;
  items: { point: string; source: ItemSource; site: string; howToHandle?: string }[];
}) {
  const Icon = tone === 'pro' ? ThumbsUp : ThumbsDown;
  return (
    <section className={CARD}>
      <h4 className="flex items-center gap-2 text-base font-semibold">
        <Icon className={cn('h-4 w-4', tone === 'pro' ? 'text-emerald-500' : 'text-[color:var(--amber)]')} aria-hidden />
        {title}
      </h4>
      {items.length ? (
        <ul className="mt-4 flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.point} className="flex items-start gap-2.5">
              <span
                className={cn('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', tone === 'pro' ? 'bg-emerald-500' : 'bg-[var(--amber)]')}
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-sm leading-6">{item.point}</p>
                {item.howToHandle ? (
                  <p className="mt-1 text-sm leading-6 text-[color:var(--t2)]">
                    <span className="font-medium text-[color:var(--t1)]">Say: </span>
                    {item.howToHandle}
                  </p>
                ) : null}
                <SourceBadge source={item.source} site={item.site} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[color:var(--t3)]">Nothing found yet.</p>
      )}
    </section>
  );
}

function OutreachCard({ outreach }: { outreach: BriefOutreach }) {
  const scripts: { icon: LucideIcon; label: string; body: string; subject?: string }[] = [
    { icon: Voicemail, label: 'Voicemail', body: outreach.voicemail },
    { icon: MessageSquareText, label: 'Text message', body: outreach.textMessage },
    { icon: Mail, label: 'Email', body: outreach.emailBody, subject: outreach.emailSubject },
  ].filter((item) => item.body);
  return (
    <Section icon={PhoneCall} title="How to reach and connect">
      {(outreach.bestChannel || outreach.bestTime) ? (
        <div className="flex flex-wrap gap-2">
          {outreach.bestChannel ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg)] px-3 py-1.5 text-xs">
              <PhoneCall className="h-3.5 w-3.5 text-[color:var(--t3)]" aria-hidden />
              {outreach.bestChannel}
            </span>
          ) : null}
          {outreach.bestTime ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg)] px-3 py-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-[color:var(--t3)]" aria-hidden />
              {outreach.bestTime}
            </span>
          ) : null}
        </div>
      ) : null}

      {outreach.opener ? (
        <div className="mt-4 rounded-xl bg-[var(--bg)] p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Opening line</p>
            <CopyButton text={outreach.opener} />
          </div>
          <p className="mt-2 text-[15px] leading-7">“{outreach.opener}”</p>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {outreach.callFlow.length ? (
          <div>
            <p className="text-sm font-medium">Call flow</p>
            <ol className="mt-3 flex flex-col gap-3">
              {outreach.callFlow.map((step, index) => (
                <li key={step} className="flex items-start gap-3 text-sm leading-6">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-xs font-medium text-[color:var(--blue)]">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
        {outreach.discoveryQuestions.length ? (
          <div>
            <p className="text-sm font-medium">Questions to ask</p>
            <ul className="mt-3 flex flex-col gap-3">
              {outreach.discoveryQuestions.map((question) => (
                <li key={question} className="flex items-start gap-2.5 text-sm leading-6">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--blue)]" aria-hidden />
                  {question}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {outreach.nextStep ? (
        <p className="mt-4 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-4 py-3 text-sm leading-6">
          <span className="font-medium">Close on: </span>
          {outreach.nextStep}
        </p>
      ) : null}

      {scripts.length ? (
        <div className="mt-4 flex flex-col gap-2">
          {scripts.map((item) => (
            <details key={item.label} className="group rounded-xl bg-[var(--bg)] px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
                <item.icon className="h-4 w-4 text-[color:var(--t3)]" aria-hidden />
                {item.label}
                <span className="ml-auto text-xs font-normal text-[color:var(--t3)] group-open:hidden">Show</span>
              </summary>
              <div className="mt-3 flex items-start justify-between gap-3">
                <div className="min-w-0 text-sm leading-6 text-[color:var(--t2)]">
                  {item.subject ? <p className="font-medium text-[color:var(--t1)]">Subject: {item.subject}</p> : null}
                  <p className="whitespace-pre-wrap">{item.body}</p>
                </div>
                <CopyButton text={item.subject ? `Subject: ${item.subject}\n\n${item.body}` : item.body} />
              </div>
            </details>
          ))}
        </div>
      ) : null}
    </Section>
  );
}

function ObjectionCard({
  question,
  why,
  answer,
  source,
  busy,
  disabled,
  onPractice,
}: {
  question: string;
  why?: string;
  answer: string;
  source: string;
  busy: boolean;
  disabled: boolean;
  onPractice: () => void;
}) {
  return (
    <div className="rounded-xl bg-[var(--bg)] p-4">
      <p className="text-[15px] font-medium leading-6">“{question}”</p>
      {why ? (
        <p className="mt-1 text-xs leading-5 text-[color:var(--t3)]">
          <span className="font-medium">The worry behind it: </span>
          {why}
        </p>
      ) : null}
      <p className="mt-3 text-sm leading-6 text-[color:var(--t2)]">
        <span className="font-medium text-[color:var(--t1)]">Say: </span>
        {answer}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {source ? <span className="text-[11px] text-[color:var(--t3)]">{source}</span> : <span />}
        <button
          type="button"
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onPractice();
          }}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[color:var(--blue)] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_40%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Mic className="h-3.5 w-3.5" aria-hidden />}
          Practice this objection
        </button>
      </div>
    </div>
  );
}

export function PracticeRunCard({ run, compact = false }: { run: PracticeRun; compact?: boolean }) {
  const result = run.result;
  const score = result?.overallScore ?? null;
  const pending = !result || result.status === 'in_progress' || result.status === 'scoring';
  const label =
    !result
      ? 'Checking the call…'
      : result.status === 'in_progress'
        ? 'Call not finished yet'
        : result.status === 'scoring'
          ? 'Scoring the call…'
          : result.status === 'abandoned'
            ? 'Call ended early'
            : result.headline || 'Post-call analysis ready';
  return (
    <div className="rounded-xl bg-[var(--bg)] p-4">
      <div className="flex items-start gap-4">
        <ScoreRing score={score} pending={pending && result?.status !== 'in_progress'} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{run.focus || 'Full practice call'}</p>
          <p className="mt-0.5 text-xs text-[color:var(--t3)]">
            {new Date(run.startedAt).toLocaleString()}
            {result?.durationSeconds ? ` · ${Math.max(1, Math.round(result.durationSeconds / 60))} min` : ''}
            {result?.grade ? ` · Grade ${result.grade}` : ''}
          </p>
          <p className="mt-2 text-sm leading-6">{label}</p>
        </div>
      </div>
      {!compact && result?.status === 'ready' ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {result.strengths.length ? (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-500">What went well</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {result.strengths.slice(0, 3).map((item) => (
                  <li key={item} className="text-sm leading-6 text-[color:var(--t2)]">{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.improvements.length ? (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--amber)]">Work on next</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {result.improvements.slice(0, 3).map((item) => (
                  <li key={item} className="text-sm leading-6 text-[color:var(--t2)]">{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      {result?.resultsPath && result.status !== 'in_progress' ? (
        <Link
          href={result.resultsPath}
          onClick={(event) => event.stopPropagation()}
          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[color:var(--blue)]"
        >
          Open full analysis
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

function ScoreRing({ score, pending }: { score: number | null; pending: boolean }) {
  const value = Math.max(0, Math.min(100, score ?? 0));
  const tone = score == null ? 'var(--t3)' : value >= 80 ? '#10b981' : value >= 60 ? 'var(--amber)' : '#ef4444';
  return (
    <div
      className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(${tone} ${value * 3.6}deg, var(--s2) 0deg)` }}
      aria-label={score == null ? 'No score yet' : `Score ${value}`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg)] text-sm font-semibold">
        {pending ? <Loader2 className="h-4 w-4 animate-spin text-[color:var(--t3)]" aria-hidden /> : score == null ? '–' : value}
      </span>
    </div>
  );
}

function SourcesCard({ sources }: { sources: { url: string; host: string }[] }) {
  return (
    <Section icon={Globe} title={`Sources (${sources.length})`} note="Pages read and cited for this brief.">
      <ul className="grid gap-2 sm:grid-cols-2">
        {sources.map((item) => (
          <li key={item.url} className="min-w-0">
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
              onClick={(event) => event.stopPropagation()}
              className="flex items-center gap-2 rounded-lg bg-[var(--bg)] px-3 py-2 text-sm hover:bg-[var(--s2)]"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{item.host}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? 'Copied' : 'Copy'}
      onClick={(event) => {
        event.stopPropagation();
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="shrink-0 rounded-md p-1 text-[color:var(--t3)] hover:bg-[var(--s2)] hover:text-[color:var(--t1)]"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function BriefSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-label="Building the brief">
      {[0, 1, 2].map((row) => (
        <div key={row} className={cn(CARD, 'animate-pulse')}>
          <div className="h-4 w-1/3 rounded bg-[var(--s2)]" />
          <div className="mt-4 h-3 w-full rounded bg-[var(--s2)]" />
          <div className="mt-2 h-3 w-5/6 rounded bg-[var(--s2)]" />
        </div>
      ))}
      <p className="text-center text-xs text-[color:var(--t3)]">
        Reading your note and files, researching the area and market, and writing the brief…
      </p>
    </div>
  );
}

export function PullRow({ pulls }: { pulls: SourcePull[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const visible = pulls.filter((pull) => pull.status !== 'skipped' && pull.kind !== 'model');
  if (!visible.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {visible.map((pull) => {
          const tone = pull.status === 'running' ? 'running' : pull.kind === 'area' ? 'web' : pull.kind;
          const style = ORIGIN_STYLE[tone];
          const Icon =
            pull.kind === 'page' ? Link2 : pull.kind === 'web' ? Globe : pull.kind === 'area' ? MapPin : pull.kind === 'file' ? Folder : UserRound;
          return (
            <button
              key={pull.kind}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(open === pull.kind ? null : pull.kind);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs',
                style.chip,
                (pull.status === 'failed' || pull.status === 'unavailable') && 'opacity-60',
              )}
            >
              {pull.status === 'running' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
              {pull.label}
            </button>
          );
        })}
      </div>
      {pulls
        .filter((pull) => pull.kind === open)
        .map((pull) => (
          <p key={pull.kind} className="text-sm leading-relaxed text-[color:var(--t2)]">
            {pull.detail}
          </p>
        ))}
    </div>
  );
}

function factTone(item: DeskFact): FactOrigin {
  if (item.origin) return item.origin;
  if (item.value === NOT_VERIFIED || item.source === 'not_verified') return 'missing';
  if (item.source === 'link') return 'page';
  if (item.source === 'web') return 'web';
  if (item.source === 'model') return 'model';
  return 'you';
}

export function FactGrid({ facts, columns = 2 }: { facts: DeskFact[]; columns?: 1 | 2 }) {
  return (
    <dl className={cn('grid gap-3', columns === 2 && 'sm:grid-cols-2')}>
      {facts.map((item) => {
        const Icon = FACT_ICONS[item.key] ?? (item.origin === 'file' ? FileText : Tag);
        const tone = factTone(item);
        const missing = tone === 'missing';
        return (
          <div key={`${item.key}-${item.value}`} className="flex items-start gap-3 rounded-xl bg-[var(--bg)] p-3.5 text-sm">
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', ORIGIN_STYLE[tone].text)} aria-hidden />
            <div className="min-w-0">
              <dt className="text-xs text-[color:var(--t3)]">{item.label}</dt>
              <dd className={cn('mt-1 break-words font-medium leading-snug', missing && 'font-normal text-[color:var(--t3)]')}>{item.value}</dd>
              <p className={cn('mt-1 text-[11px]', ORIGIN_STYLE[tone].text)}>{item.detail || ORIGIN_STYLE[tone].label}</p>
            </div>
          </div>
        );
      })}
    </dl>
  );
}
