'use client';

import {
  PracticeTranscriptReplay,
  type PracticeTranscriptCoaching,
  type PracticeTranscriptMessage,
} from '@/components/training/PracticeTranscriptReplay';
import { PracticeWhatHappenedChat } from '@/components/training/PracticeWhatHappenedChat';
import type { UserTurnCoachingRow } from '@/features/training/coachingMetricDetail';

/** Shared post-call coaching UI for Training Hub (rep and manager see the same layout). */
export type TrainingPostCallCoachingSectionsProps = {
  coachingItems: UserTurnCoachingRow[];
  transcript: PracticeTranscriptMessage[];
  personaName: string;
  coachingByIndex?: Map<number, PracticeTranscriptCoaching>;
  isLoadingCoaching?: boolean;
  showCoachingHint?: boolean;
  userTurnCount: number;
  hasScoreData: boolean;
};

export function TrainingPostCallCoachingSections({
  coachingItems,
  transcript,
  personaName,
  coachingByIndex,
  isLoadingCoaching = false,
  showCoachingHint = false,
  userTurnCount,
  hasScoreData,
}: TrainingPostCallCoachingSectionsProps) {
  const showWhatHappened =
    coachingItems.length > 0 || (userTurnCount > 0 && (isLoadingCoaching || hasScoreData));

  return (
    <div className="space-y-6">
      {showWhatHappened ? (
        <PracticeWhatHappenedChat items={coachingItems} isLoading={isLoadingCoaching && !hasScoreData} />
      ) : null}

      {transcript.length > 0 ? (
        <PracticeTranscriptReplay
          messages={transcript}
          personaName={personaName}
          coachingByIndex={coachingByIndex}
          showCoachingHint={showCoachingHint}
          showInlineCoaching={false}
          presentation="timeline"
          panelChrome="enterprise"
          defaultOpen
          messagesViewportClassName="sn-scrollbar-none max-h-[min(34rem,62vh)] overflow-y-auto pr-1"
        />
      ) : null}
    </div>
  );
}
