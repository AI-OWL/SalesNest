'use client';

import { useState } from 'react';
import { ChevronDown, Loader2, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  PRACTICE_STAGES,
  buildPracticeStagePrompt,
  formatPracticeConversationContext,
  formatPracticeDifficultyDuration,
  type PracticeStage,
  type PracticeStageId,
  type PracticeStageScenario,
} from '@/features/training/practiceStagesCatalog';

type PracticeStagesSectionProps = {
  industryLabel?: string | null;
  onStartScenario: (input: { scenarioId: string; prompt: string }) => Promise<void>;
  startingScenarioId?: string | null;
};

function ScenarioPracticeBox({
  stage,
  scenario,
  starting,
  onStart,
}: {
  stage: PracticeStage;
  scenario: PracticeStageScenario;
  starting: boolean;
  onStart: () => void;
}) {
  return (
    <article
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]',
        'px-4 py-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:px-5',
        'dark:bg-[color:var(--s2)]/50',
      )}
    >
      <div className="min-w-0 space-y-2.5">
        <h4 className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
          {scenario.title}
        </h4>
        <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{scenario.situation}</p>
        <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
          <span className="font-medium text-[color:var(--t1)]">Practice goal. </span>
          {scenario.practiceGoal}
        </p>
        <p className="text-sn-xs text-[color:var(--t3)]">
          {formatPracticeDifficultyDuration(scenario.difficulty, scenario.durationMinutes)}
        </p>
        <p className="text-sn-xs text-[color:var(--t3)]">
          {formatPracticeConversationContext(scenario.channel, scenario.prospectTone)}
        </p>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className={cn(
            'inline-flex items-center gap-2 rounded-full bg-[color:var(--blue)] px-4 py-2',
            'text-sn-xs font-semibold text-white transition-opacity hover:opacity-90',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {starting ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Mic className="size-3.5" aria-hidden />
          )}
          {starting ? 'Starting…' : 'Start practice'}
        </button>
      </div>
      <span className="sr-only">
        Stage {stage.label}. Scenario {scenario.title}.
      </span>
    </article>
  );
}

export function PracticeStagesSection({
  industryLabel,
  onStartScenario,
  startingScenarioId = null,
}: PracticeStagesSectionProps) {
  // Only one stage open at a time; full conversation is opt-in.
  const [openStageId, setOpenStageId] = useState<PracticeStageId | null>('start-conversation');

  return (
    <section className="space-y-5" aria-labelledby="practice-stages-heading">
      <div>
        <h2
          id="practice-stages-heading"
          className="text-sn-md font-semibold tracking-tight text-[color:var(--t1)]"
        >
          What do you want to practice?
        </h2>
        <p className="mt-1.5 max-w-2xl text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Pick one stage to focus your call. Full conversations stay separate so practice stays
          clear and voice time stays efficient.
        </p>
      </div>

      <div className="space-y-2.5">
        {PRACTICE_STAGES.map((stage) => {
          const open = openStageId === stage.id;
          return (
            <div
              key={stage.id}
              className={cn(
                'overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/55',
                'dark:bg-[color:var(--s2)]/40',
              )}
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenStageId(open ? null : stage.id)}
                className="flex w-full items-start gap-3 px-4 py-3.5 text-left sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                    {stage.label}
                  </span>
                  <span className="mt-0.5 block text-sn-xs leading-relaxed text-[color:var(--t3)]">
                    {stage.description}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    'mt-0.5 size-4 shrink-0 text-[color:var(--t3)] transition-transform',
                    open && 'rotate-180',
                  )}
                  aria-hidden
                />
              </button>

              {open ? (
                <div className="space-y-3 border-t border-[color:var(--line2)] px-4 py-4 sm:px-5">
                  {stage.scenarios.map((scenario) => (
                    <ScenarioPracticeBox
                      key={scenario.id}
                      stage={stage}
                      scenario={scenario}
                      starting={startingScenarioId === scenario.id}
                      onStart={() => {
                        void onStartScenario({
                          scenarioId: scenario.id,
                          prompt: buildPracticeStagePrompt(stage, scenario, industryLabel),
                        });
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
