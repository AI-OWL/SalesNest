import type { Block } from '@/features/hatch-course-rooms/types';
import {
  isIntroBlock,
  isReadBlock,
  isGamePlanBlock,
  isQuizBlock,
  isInteractiveCallBlock,
  isReflectionBlock,
  isDebriefBlock,
} from '@/features/hatch-course-rooms/types';
import { IntroBlockCard } from '@/features/hatch-course-rooms/components/blocks/IntroBlockCard';
import { ReadBlockCard } from '@/features/hatch-course-rooms/components/blocks/ReadBlockCard';
import { GamePlanBlockCard } from '@/features/hatch-course-rooms/components/blocks/GamePlanBlockCard';
import { QuizBlockCard } from '@/features/hatch-course-rooms/components/blocks/QuizBlockCard';
import { InteractiveCallBlockCard } from '@/features/hatch-course-rooms/components/blocks/InteractiveCallBlockCard';
import { ReflectionBlockCard } from '@/features/hatch-course-rooms/components/blocks/ReflectionBlockCard';
import { DebriefBlockCard } from '@/features/hatch-course-rooms/components/blocks/DebriefBlockCard';

const noop = () => {};

export function BlockPreview({ block }: { block: Block }) {
  if (isIntroBlock(block)) return <IntroBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isReadBlock(block)) return <ReadBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isGamePlanBlock(block)) return <GamePlanBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isQuizBlock(block)) return <QuizBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isInteractiveCallBlock(block)) return <InteractiveCallBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isReflectionBlock(block)) return <ReflectionBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isDebriefBlock(block)) return <DebriefBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  return <div className="p-4 text-muted-foreground text-sm">Unknown block type</div>;
}
