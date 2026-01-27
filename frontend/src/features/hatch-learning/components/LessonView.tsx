'use client';

import { motion } from 'framer-motion';
import { ReadingBlock } from './ReadingBlock';
import { InlineQuizBlock } from './InlineQuizBlock';
import { InlineCallBlock } from './InlineCallBlock';

interface ContentBlock {
  id: string;
  block_type: 'reading' | 'inline_quiz' | 'inline_call';
  order_index: number;
  title: string | null;
  content: Record<string, unknown> | null;
  is_completed: boolean;
}

interface LessonViewProps {
  blocks: Array<ContentBlock>;
  onBlockComplete: (blockId: string) => void;
  onQuizSubmit: (
    blockId: string,
    answers: Array<{ question_id: string; selected_answer: string }>,
  ) => void;
  onCallStart: (blockId: string) => void;
  onCallComplete: (blockId: string) => void;
}

export function LessonView({
  blocks,
  onBlockComplete,
  onQuizSubmit,
  onCallStart,
  onCallComplete,
}: LessonViewProps) {
  const sortedBlocks = [...blocks].sort(
    (a, b) => a.order_index - b.order_index,
  );

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 },
  };

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {sortedBlocks.map((block) => (
        <motion.div key={block.id} variants={item}>
          {block.block_type === 'reading' && (
            <ReadingBlock
              block={block}
              isCompleted={block.is_completed}
              onVisible={() => onBlockComplete(block.id)}
            />
          )}
          {block.block_type === 'inline_quiz' && (
            <InlineQuizBlock
              block={block}
              isCompleted={block.is_completed}
              onSubmit={(answers) => onQuizSubmit(block.id, answers)}
            />
          )}
          {block.block_type === 'inline_call' && (
            <InlineCallBlock
              block={block}
              isCompleted={block.is_completed}
              onStart={() => onCallStart(block.id)}
              onComplete={() => onCallComplete(block.id)}
            />
          )}
        </motion.div>
      ))}
    </motion.div>
  );
}
