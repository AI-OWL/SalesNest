import type { Block } from '@/features/hatch-course-rooms/types';
import {
  isIntroBlock,
  isReadBlock,
  isKeyTakeawayBlock,
  isGamePlanBlock,
  isQuizBlock,
  isQuickAnswerBlock,
  isInteractiveCallBlock,
  isFlashcardBlock,
  isIcpProfileHighlightBlock,
  isSignalMatchBlock,
  isPhrasePickerBlock,
  isDebriefBlock,
} from '@/features/hatch-course-rooms/types';
import {
  IntroBlockCard,
  ReadBlockCard,
  KeyTakeawayCard,
  GamePlanBlockCard,
  QuizBlockCard,
  QuickAnswerCard,
  InteractiveCallBlockCard,
  FlashcardCard,
  IcpProfileHighlightCard,
  SignalMatchCard,
  PhrasePickerCard,
  DebriefBlockCard,
} from '@/features/hatch-course-rooms/components/blocks';

const noop = () => {};

export function BlockPreview({ block }: { block: Block }) {
  if (isIntroBlock(block)) return <IntroBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isReadBlock(block)) return <ReadBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isKeyTakeawayBlock(block)) return <KeyTakeawayCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isGamePlanBlock(block)) return <GamePlanBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isQuizBlock(block)) return <QuizBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isQuickAnswerBlock(block)) return <QuickAnswerCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isInteractiveCallBlock(block)) return <InteractiveCallBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isFlashcardBlock(block)) return <FlashcardCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isIcpProfileHighlightBlock(block)) return <IcpProfileHighlightCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isSignalMatchBlock(block)) return <SignalMatchCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isPhrasePickerBlock(block)) return <PhrasePickerCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isDebriefBlock(block)) return <DebriefBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  return <div className="p-4 text-muted-foreground text-sm">Unknown block type</div>;
}
