'use client';

import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, Loader2, GraduationCap } from 'lucide-react';
import {
  arenaStart,
  arenaCallComplete,
  arenaMentorComplete,
  type ArenaStartResponse,
  type ArenaCallCompleteResponse,
  type ArenaMentorCompleteResponse,
} from '@/features/hatch-learning/api';
import { ArenaIntro } from '../screenFlow/screens/ArenaIntro';
import { SituationBrief } from '../screenFlow/screens/SituationBrief';
import { ArenaCallLive } from '../screenFlow/screens/ArenaCallLive';
import { ArenaMentor } from '../screenFlow/screens/ArenaMentor';
import type { Screen } from '../screenFlow/screenFlowTypes';

type ArenaPhase = 'intro' | 'situation_brief' | 'call' | 'mentor' | 'complete';

export interface ArenaFlowProps {
  moduleId: string;
  moduleTitle: string;
  onBack: () => void;
  onCompleteModule: () => void;
}

export function ArenaFlow({
  moduleId,
  moduleTitle,
  onBack,
  onCompleteModule,
}: ArenaFlowProps) {
  const [phase, setPhase] = useState<ArenaPhase>('intro');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<ArenaStartResponse['session'] | null>(null);
  const [progress, setProgress] = useState<ArenaStartResponse['progress'] | null>(null);
  const [prospectPreview, setProspectPreview] = useState<ArenaStartResponse['prospect_preview'] | null>(null);
  const [grade, setGrade] = useState<ArenaCallCompleteResponse['grade'] | null>(null);
  const [mentorConfig, setMentorConfig] = useState<ArenaCallCompleteResponse['mentor_config'] | null>(null);

  const handleStartArena = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await arenaStart(moduleId);
    if (result.error || !result.data) {
      setError(result.error ?? 'Failed to start arena');
      setLoading(false);
      return;
    }
    setSession(result.data.session);
    setProgress(result.data.progress);
    setProspectPreview(result.data.prospect_preview);
    setPhase('situation_brief');
    setLoading(false);
  }, [moduleId]);

  const handleSituationBriefComplete = useCallback(() => {
    setPhase('call');
  }, []);

  const handleCallComplete = useCallback(
    async (data: {
      repTranscript: { speaker: string; text: string; timestamp?: string }[];
      botTranscript: { speaker: string; text: string; timestamp?: string }[];
      durationSeconds: number;
    }) => {
      setLoading(true);
      setError(null);
      const result = await arenaCallComplete(moduleId, {
        rep_transcript: data.repTranscript as unknown as Record<string, unknown>[],
        bot_transcript: data.botTranscript as unknown as Record<string, unknown>[],
        duration_seconds: data.durationSeconds,
      });
    if (result.error || !result.data) {
      setError(result.error ?? 'Failed to submit call');
      setLoading(false);
      return;
    }
    setGrade(result.data.grade);
    setMentorConfig(result.data.mentor_config);
    setPhase('mentor');
    setLoading(false);
  },
  [moduleId]);

  const handleMentorComplete = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await arenaMentorComplete(moduleId);
    if (result.error || !result.data) {
      setError(result.error ?? 'Failed to continue');
      setLoading(false);
      return;
    }
    const data = result.data as ArenaMentorCompleteResponse;
    setProgress(data.progress);
    if (data.graduated) {
      setPhase('complete');
      onCompleteModule();
      setLoading(false);
      return;
    }
    if (data.action === 'terminate') {
      setPhase('complete');
      onCompleteModule();
      setLoading(false);
      return;
    }
    if (data.next_session) {
      setSession(data.next_session as ArenaStartResponse['session']);
    }
    setPhase('situation_brief');
    setLoading(false);
  }, [moduleId, onCompleteModule]);

  if (phase === 'intro') {
    const arenaIntroScreen: Screen = {
      id: 'arena-intro',
      type: 'arena_intro',
      payload: {
        title: moduleTitle,
        body: 'Five focused conversation drills — your pitch, discovery, objection handling (reframe + solution), closing — then one final full call with the same prospect. Pass each stage to advance; unlimited retries until you pass.',
        stages: [
          { title: 'Your pitch', desc: 'Hook, outcome, permission — no feature dump' },
          { title: 'Discovery', desc: 'Pain, consequence, how they buy' },
          { title: 'Objection handling', desc: 'Clarify, reframe, path forward' },
          { title: 'Closing', desc: 'Tie to pain, lock next step' },
          { title: 'Final conversation', desc: 'Full run in one continuous call' },
        ],
        footer: 'Brief → Call → Mentor debrief (feedback first, then your questions)',
      },
    };
    return (
      <div className="relative flex min-h-0 flex-1 flex-col">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="absolute left-4 top-4 z-20 gap-1"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </Button>
        <ArenaIntro
          screen={arenaIntroScreen}
          onComplete={() => {}}
          onEnterArena={loading ? undefined : handleStartArena}
          fullScreen
        />
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/60">
            <Loader2 className="h-8 w-8 animate-spin text-hatchFlow-accent" />
          </div>
        )}
        {error && (
          <p className="absolute bottom-24 left-0 right-0 text-center text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (phase === 'situation_brief' && session) {
    const brief = session.situation_brief as Record<string, unknown>;
    const screen: Screen = {
      id: 'arena-situation-brief',
      type: 'situation_brief',
      payload: {
        stageTitle: typeof brief?.stageTitle === 'string' ? brief.stageTitle : 'Situation Brief',
        ...(typeof brief?.stageIndex === 'number' && { stageIndex: brief.stageIndex }),
        ...(brief?.profile != null && { profile: brief.profile }),
      } as import('../screenFlow/screenFlowTypes').SituationBriefScreen['payload'],
    };
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1">
          <ChevronLeft className="h-4 w-4" />
          Back
        </Button>
        {progress && (
          <div className="flex gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
            {progress.stages.map((s) => (
              <span
                key={s.stage}
                className={
                  s.status === 'current'
                    ? 'font-medium text-hatchFlow-accent'
                    : s.status === 'passed'
                      ? 'text-muted-foreground'
                      : 'text-muted-foreground/70'
                }
              >
                {s.title}
                {s.status === 'current' ? ` (Attempt ${session.attempt})` : ''}
              </span>
            ))}
          </div>
        )}
        <SituationBrief
          screen={screen}
          onComplete={handleSituationBriefComplete}
          onContinue={handleSituationBriefComplete}
        />
      </div>
    );
  }

  if (phase === 'call' && session) {
    const setup = session.call_setup as Record<string, unknown>;
    const timeLimitSeconds = typeof session.time_limit_seconds === 'number' ? session.time_limit_seconds : 180;
    const screen: Screen = {
      id: 'arena-call',
      type: 'arena_call',
      payload: {
        stageTitle: typeof session.stage_title === 'string' ? session.stage_title : 'Call',
        timeLimitSeconds,
        ...(typeof setup?.prospectName === 'string' && { prospectName: setup.prospectName }),
        ...(typeof setup?.prospectSubtitle === 'string' && { prospectSubtitle: setup.prospectSubtitle }),
        ...(typeof setup?.instruction === 'string' && { instruction: setup.instruction }),
        ...(typeof setup?.voicePlaceholder === 'string' && { voicePlaceholder: setup.voicePlaceholder }),
      } as import('../screenFlow/screenFlowTypes').ArenaCallScreen['payload'],
    };
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        <p className="text-sm text-muted-foreground">
          Stage: {session.stage_title} — Time limit: {Math.floor((session.time_limit_seconds ?? 180) / 60)} min
        </p>
        <ArenaCallLive screen={screen as any} onComplete={handleCallComplete} />
        {loading && (
          <div className="flex justify-center py-4">
            <Loader2 className="h-6 w-6 animate-spin text-hatchFlow-accent" />
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  if (phase === 'mentor' && mentorConfig && grade) {
    const stageTitle =
      typeof mentorConfig.stageTitle === 'string' ? mentorConfig.stageTitle : 'Debrief';
    const screen: Screen = {
      id: 'arena-mentor',
      type: 'arena_mentor',
      payload: {
        ...mentorConfig,
        stageTitle,
        passed: grade.passed,
        score: grade.score,
        strengths: grade.strengths,
        weaknesses: grade.weaknesses,
      } as unknown as import('../screenFlow/screenFlowTypes').ArenaMentorScreen['payload'],
    };
    return (
      <div className="w-full px-4 py-6">
        <ArenaMentor screen={screen} moduleId={moduleId} onComplete={handleMentorComplete} />
        <div className="mt-4 flex justify-center">
          <Button onClick={handleMentorComplete} disabled={loading} className="gap-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Continue
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  if (phase === 'complete') {
    return (
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 text-center">
        <GraduationCap className="mx-auto h-16 w-16 text-hatchFlow-accent" />
        <h1 className="text-2xl font-bold">Conversation Arena complete</h1>
        <p className="text-muted-foreground">You&apos;ve passed every stage, including the final full conversation. Great work!</p>
        <Button onClick={onCompleteModule}>Next mission</Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="h-8 w-8 animate-spin text-hatchFlow-accent" />
    </div>
  );
}
