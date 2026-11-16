'use client';

import { useMemo, useState } from 'react';
import type { CallProfileData, VoiceSessionMetric } from './RepVoiceAnalytics';
import { RepVoiceAnalytics } from './RepVoiceAnalytics';
import { nextStepFromCallAnalysis } from './repVoiceDeliveryCoaching';
import {
  CoachCard,
  ScoreGauge,
  ScoreTrendChart,
  SkillTabs,
  VOICE_GOAL,
  VoiceSkillsEmpty,
  VoiceSkillsSkeleton,
  type VoiceCallPoint,
} from './voiceSkillsPanels';

const LAST_N = 20;

type FocusId = 'objection_handling' | 'tonality' | 'pacing' | 'talk_listen';

const FOCUS_TABS: {
  id: FocusId;
  chip: string;
  category: string;
  sessionScore: (s: VoiceSessionMetric) => number | null;
}[] = [
  {
    id: 'objection_handling',
    chip: 'Objection handling',
    category: 'emotional_tone',
    sessionScore: (s) => num(s.dimensions?.objection_handling ?? s.scores?.objection_handling),
  },
  {
    id: 'tonality',
    chip: 'Tonality',
    category: 'tone_timbre',
    sessionScore: (s) => num(s.dimensions?.tonality ?? s.scores?.tonality),
  },
  {
    id: 'pacing',
    chip: 'Pace and pacing',
    category: 'pace_rhythm',
    sessionScore: (s) => num(s.dimensions?.pacing ?? s.scores?.speaking_pace ?? s.scores?.pacing),
  },
  {
    id: 'talk_listen',
    chip: 'Talk / listen',
    category: 'conversational_dynamics',
    sessionScore: (s) => num(s.dimensions?.talk_listen_ratio ?? s.scores?.talk_listen),
  },
];

function num(v: unknown): number | null {
  if (typeof v !== 'number' || Number.isNaN(v)) return null;
  return v;
}

function sessionTime(s: VoiceSessionMetric): number {
  if (!s.completed_at) return 0;
  const t = new Date(s.completed_at).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function lastCallSeries(
  sessions: VoiceSessionMetric[],
  pick: (s: VoiceSessionMetric) => number | null,
): VoiceCallPoint[] {
  return [...sessions]
    .sort((a, b) => sessionTime(a) - sessionTime(b))
    .flatMap((s) => {
      const score = pick(s);
      if (score == null) return [];
      return [{ score: Math.round(score), at: s.completed_at }];
    })
    .slice(-LAST_N);
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export function RepVoiceDeliveryPractice({
  profile,
  loading = false,
  skillsOnly = false,
}: {
  profile: CallProfileData | null | undefined;
  loading?: boolean;
  /** Pills, score gauge, next step, and trend chart — omit call analysis table. */
  skillsOnly?: boolean;
}) {
  const tabs = useMemo(() => {
    if (!profile) return [];
    const sessions = profile.sessions ?? [];
    const dims = profile.dimensions;
    const fallback: Record<FocusId, number | null> = {
      objection_handling: num(dims?.objection_handling),
      tonality: num(dims?.tonality),
      pacing: num(dims?.pacing),
      talk_listen: num(dims?.talk_listen_ratio),
    };
    return FOCUS_TABS.map((tab) => {
      const series = lastCallSeries(sessions, tab.sessionScore);
      const scores = series.map((p) => p.score);
      const avg = mean(scores) ?? (fallback[tab.id] != null ? Math.round(fallback[tab.id]!) : null);
      const first = scores[0];
      const last = scores[scores.length - 1];
      const delta = scores.length >= 2 && first != null && last != null ? last - first : null;
      const best = scores.length ? Math.max(...scores) : null;
      return { ...tab, series, score: avg, delta, best, average: mean(scores) };
    });
  }, [profile]);

  const focusId = useMemo(() => {
    const ranked = [...tabs].filter((t) => t.score != null).sort((a, b) => (a.score ?? 101) - (b.score ?? 101));
    return ranked[0]?.id ?? null;
  }, [tabs]);

  const defaultId = focusId ?? 'tonality';
  const [activeId, setActiveId] = useState<FocusId | null>(null);
  const selectedId = activeId ?? defaultId;
  const selected = tabs.find((t) => t.id === selectedId) ?? tabs[0];
  const coaching = selected ? nextStepFromCallAnalysis(profile, selected.id) : null;

  if (loading && !profile) {
    return <VoiceSkillsSkeleton />;
  }

  const sessionCount = profile?.sessions?.length ?? 0;
  if (!profile || sessionCount === 0 || (profile.calls_analyzed === 0 && !profile.voice)) {
    return <VoiceSkillsEmpty />;
  }

  if (!selected || !coaching) {
    return <VoiceSkillsEmpty />;
  }

  return (
    <div className="space-y-4">
      <SkillTabs
        tabs={tabs}
        selectedId={selected.id}
        focusId={focusId}
        onSelect={(id) => setActiveId(id as FocusId)}
      />
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <ScoreGauge
          score={selected.score}
          goal={VOICE_GOAL}
          delta={selected.delta}
          callCount={selected.series.length}
          best={selected.best}
          average={selected.average}
          accent={selected.id === focusId ? 'var(--r)' : 'var(--blue)'}
        />
        <CoachCard
          headline={coaching.headline}
          intro={coaching.intro}
          example={coaching.example}
          skillId={selected.id}
        />
      </div>
      <ScoreTrendChart points={selected.series} goal={VOICE_GOAL} isFocus={selected.id === focusId} />
      {skillsOnly ? null : <RepVoiceAnalytics profile={profile} />}
    </div>
  );
}
