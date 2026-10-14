'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { analyticsRangeMetricsCaption, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AdminSectionInsight } from '@/lib/analytics/adminSectionInsights';
import { specificRecommendation } from '@/lib/wording';
import { cn } from '@/lib/utils';

export type ReportConversation = {
  id: string;
  repName: string | null;
  title: string;
  prospectName: string | null;
  practicedAt: string | null;
  score: number | null;
  why: string;
  improve: string;
};

const ALL = 'all';

function formatWhen(iso: string | null): string {
  if (!iso) return '';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  return t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function mapReportConversations(
  rows: VoiceLiveAnalyticsPayload['recent_conversations'],
): ReportConversation[] {
  return (rows ?? []).map((row) => ({
    id: row.session_id,
    repName: row.rep_name?.trim() || null,
    title: row.title?.trim() || 'Practice',
    prospectName: row.prospect_name?.trim() || null,
    practicedAt: row.practiced_at ?? null,
    score: row.score ?? null,
    why: row.why?.trim() || 'This conversation does not have a score yet.',
    improve: row.improve?.trim() || 'Review this conversation before the next practice.',
  }));
}

function conversationLabel(row: ReportConversation): string {
  const when = formatWhen(row.practicedAt);
  const who = row.repName || 'Rep';
  const bits = [when, who, row.title].filter(Boolean);
  return bits.join(' · ');
}

type Lines = { source: string; why: string; improve: string };

function firstAction(insight: AdminSectionInsight | null, fallback: string): string {
  const action = insight?.actions?.[0]?.trim();
  return action || fallback;
}

export function readingForSection(input: {
  section: 'team' | 'courses' | 'voice' | 'crm' | 'onboarding';
  dateRange: AnalyticsDateRange;
  insight: AdminSectionInsight | null;
  voice: VoiceLiveAnalyticsPayload | null;
}): Lines {
  const period = analyticsRangeMetricsCaption(input.dateRange);
  const summary = input.insight?.summary?.trim();
  const headline = input.insight?.headline?.trim();

  if (input.section === 'voice') {
    const voicePayload = input.voice;
    const s = voicePayload?.summary;
    if (!voicePayload || !s) {
      return {
        source: `Practice conversations over ${period.toLowerCase()}.`,
        why: summary || headline || 'Scores appear after reps finish practice.',
        improve: firstAction(input.insight, 'Have reps finish a practice conversation.'),
      };
    }
    const scored = s.scored_sessions ?? voicePayload.scored_sessions;
    const voice = s.voice_sessions ?? voicePayload.voice_sessions;
    const text = s.text_sessions ?? voicePayload.text_sessions;
    const avg = s.avg_score ?? voicePayload.avg_session_score;
    const weak = s.weakest_skill ?? voicePayload.weakest_skill;
    const weakScore = s.weakest_skill_score ?? voicePayload.weakest_skill_score;
    const needs = s.needs_coaching_reps ?? voicePayload.needs_coaching_reps;
    return {
      source: `Combined from ${scored.toLocaleString()} scored conversations over ${period.toLowerCase()}. ${voice.toLocaleString()} voice and ${text.toLocaleString()} text.`,
      why:
        avg != null && weak
          ? `The average is ${avg} because ${weak} is the weak skill${weakScore != null ? ` at ${weakScore}` : ''}.`
          : summary || headline || 'There are no scored conversations in this period yet.',
      improve:
        needs > 0 && weak
          ? `Coach the ${needs} rep${needs === 1 ? '' : 's'} under 60, starting with ${weak}.`
          : firstAction(input.insight, 'Keep the current practice rhythm.'),
    };
  }

  if (input.section === 'team') {
    return {
      source: `Combined from team training and practice over ${period.toLowerCase()}.`,
      why: summary || headline || 'Open a rep to see the lesson or conversation behind a number.',
      improve: firstAction(input.insight, 'Open a rep who needs a conversation this week.'),
    };
  }

  if (input.section === 'courses') {
    return {
      source: `Combined lesson progress over ${period.toLowerCase()}.`,
      why: summary || headline || 'This is how far the team has moved through training.',
      improve: firstAction(input.insight, 'Open the lesson where reps are stopping.'),
    };
  }

  if (input.section === 'crm') {
    return {
      source: `CRM and connected tools over ${period.toLowerCase()}. Deal notes and connection health for the whole period.`,
      why: summary || headline || 'This shows whether deal notes are up to date.',
      improve: firstAction(input.insight, 'Connect a CRM if deal notes are missing.'),
    };
  }

  return {
    source: 'Company Information and Hatch readiness for the organization.',
    why: summary || headline || 'This shows whether company knowledge is ready for training.',
    improve: firstAction(input.insight, 'Fill the company knowledge that training still needs.'),
  };
}

function Column({ label, body }: { label: string; body: string }) {
  return (
    <div className="min-w-0 md:px-4 md:first:pl-0 md:last:pr-0">
      <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
        {label}
      </p>
      <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t1)]">{body}</p>
    </div>
  );
}

export function AnalyticsReportReading({
  combined,
  conversations,
  selectedId,
  onSelect,
  periodLabel,
}: {
  combined: Lines;
  conversations: ReportConversation[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  periodLabel: string;
}) {
  const selected = conversations.find((row) => row.id === selectedId) ?? null;
  const [open, setOpen] = useState(false);
  const when = selected ? formatWhen(selected.practicedAt) : '';
  const who = selected
    ? [selected.repName || 'Rep', selected.prospectName ? `with ${selected.prospectName}` : null]
        .filter(Boolean)
        .join(' ')
    : '';
  const source = selected
    ? `One conversation. ${who}${when ? ` on ${when}` : ''}. ${selected.title}.`
    : combined.source;
  const why = selected ? selected.why : combined.why;
  const improveRaw = selected ? selected.improve : combined.improve;
  const improve = specificRecommendation(improveRaw, [
    selected?.repName ?? '',
    selected?.prospectName ?? '',
  ]);

  return (
    <section
      aria-label="How to read this report"
      className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left sm:px-5"
      >
        <Info className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
        <span className="shrink-0 text-sn-sm font-semibold text-[color:var(--t1)]">How to read this</span>
        <span className="min-w-0 flex-1 truncate text-sn-xs text-[color:color-mix(in_oklab,var(--t1)_32%,var(--t2))]">
          {why}
        </span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-[color:var(--t2)] transition-transform duration-200', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open ? (
        <div className="border-t border-[color:var(--line2)] px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <Select
              value={selected?.id ?? ALL}
              onValueChange={(value) => onSelect(value === ALL ? null : value)}
            >
              <SelectTrigger
                className="h-9 w-full sm:w-[min(100%,22rem)]"
                aria-label="Conversation"
              >
                <SelectValue placeholder="All conversations in this period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All conversations in this period</SelectItem>
                {conversations.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {conversationLabel(row)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-0 md:divide-x md:divide-[color:var(--line2)]">
            <Column label="Where this comes from" body={source} />
            <Column label="Why" body={why} />
            {improve ? <Column label="How to improve" body={improve} /> : null}
          </div>

          {selected ? (
            <p className={cn('mt-3 text-sn-xs leading-relaxed text-[color:var(--t2)]')}>
              The charts on this page stay combined for {periodLabel.toLowerCase()}.{' '}
              <Link
                href={`/training/${selected.id}/results`}
                className="font-medium text-[color:var(--blue)] hover:underline"
              >
                View this conversation
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
