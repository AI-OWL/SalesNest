'use client';

import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { A_BODY, A_EYEBROW, A_FOCUS, A_META, A_NUM, scoreToneClass } from '@/components/analytics/analyticsUi';
import { ANALYTICS_CARD, MOTION } from '@/components/analytics/ui/motion';
import { analyticsRangeMetricsCaption, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AdminSectionInsight } from '@/lib/analytics/adminSectionInsights';
import { adminDisplayCopy } from '@/components/analytics/adminPage/adminAnalyticsShared';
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
  section: 'team' | 'courses' | 'voice' | 'training-calls' | 'voice-delivery' | 'crm' | 'onboarding';
  dateRange: AnalyticsDateRange;
  insight: AdminSectionInsight | null;
  voice: VoiceLiveAnalyticsPayload | null;
}): Lines {
  const period = analyticsRangeMetricsCaption(input.dateRange);
  const summary = input.insight?.summary?.trim();
  const headline = input.insight?.headline?.trim();

  if (input.section === 'voice' || input.section === 'training-calls' || input.section === 'voice-delivery') {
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

type ReadingField = { id: string; label: string; body: string };

function ReadingFields({
  fields,
  reduceMotion,
}: {
  fields: ReadingField[];
  reduceMotion: boolean;
}) {
  return (
    <dl className="grid grid-cols-1 md:grid-cols-3 md:divide-x md:divide-[color:var(--line2)]">
      {fields.map((field, index) => (
        <div
          key={field.id}
          className={cn(
            'min-w-0 px-4 py-4 sm:px-5 sm:py-5',
            index > 0 && 'border-t border-[color:var(--line2)] md:border-t-0',
          )}
        >
          <dt className={A_EYEBROW}>{field.label}</dt>
          <motion.dd
            key={field.body}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.22, ease: MOTION.ease }}
            className={cn('mt-2', A_BODY)}
          >
            {adminDisplayCopy(field.body)}
          </motion.dd>
        </div>
      ))}
    </dl>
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
  const reduceMotion = useReducedMotion() ?? false;

  const selected = conversations.find((row) => row.id === selectedId) ?? null;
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
  const improve = selected ? selected.improve : combined.improve;

  const contentKey = selected?.id ?? 'period';

  const fields: ReadingField[] = [
    { id: 'source', label: 'Source', body: source },
    { id: 'why', label: 'Why', body: why },
    { id: 'improve', label: 'Improve', body: improve },
  ];

  return (
    <section aria-label="How to read this report" className={cn(ANALYTICS_CARD, 'overflow-hidden')}>
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <h2 className="text-sn-sm font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            How to read this
          </h2>
          <p className={cn('mt-1 max-w-lg', A_META)}>
            {selected
              ? 'Drill into one conversation. Charts stay on the full period.'
              : 'Source, interpretation, and next step for this tab.'}
          </p>
        </div>

        {(conversations.length > 0 || (selected && selected.score != null)) ? (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
            {selected && selected.score != null ? (
              <span className={cn('text-sn-lg leading-none', A_NUM, scoreToneClass(selected.score))}>
                {Math.round(selected.score)}
              </span>
            ) : null}
            {conversations.length > 0 ? (
              <Select
                value={selected?.id ?? ALL}
                onValueChange={(value) => onSelect(value === ALL ? null : value)}
              >
                <SelectTrigger
                  className={cn(
                    'h-9 w-full min-w-[14rem] rounded-lg border-[color:var(--line2)] bg-transparent shadow-none sm:w-[17rem]',
                    A_FOCUS,
                  )}
                  aria-label="Conversation"
                >
                  <SelectValue placeholder="All conversations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All conversations</SelectItem>
                  {conversations.map((row) => (
                    <SelectItem key={row.id} value={row.id}>
                      {conversationLabel(row)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="border-t border-[color:var(--line2)]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={contentKey}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2, ease: MOTION.ease }}
          >
            <ReadingFields fields={fields} reduceMotion={reduceMotion} />
          </motion.div>
        </AnimatePresence>
      </div>

      {selected ? (
        <div
          className="flex flex-col gap-2 border-t border-[color:var(--line2)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        >
          <p className={A_META}>Combined charts · {periodLabel.toLowerCase()}</p>
          <Link
            href={`/training/${selected.id}/results`}
            className={cn(
              'inline-flex items-center gap-1 text-sn-sm font-medium text-[color:var(--blue)] hover:underline',
              A_FOCUS,
            )}
          >
            View conversation
            <ArrowUpRight className="size-3.5 shrink-0 opacity-70" aria-hidden />
          </Link>
        </div>
      ) : null}
    </section>
  );
}
