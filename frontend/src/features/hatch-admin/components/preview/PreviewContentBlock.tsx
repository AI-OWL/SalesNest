'use client';

import { motion } from 'framer-motion';
import { BookOpen, MessageSquare, Phone, type LucideIcon } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';
import type { ContentBlockPreview } from '@/features/hatch-admin/api';

interface PreviewContentBlockProps {
  block: ContentBlockPreview;
}

const BLOCK_ICONS: Record<string, LucideIcon> = {
  reading: BookOpen,
  inline_quiz: MessageSquare,
  inline_call: Phone,
  intro: BookOpen,
  read: BookOpen,
  key_takeaway: BookOpen,
  game_plan: MessageSquare,
  quiz: MessageSquare,
  quick_answer: MessageSquare,
  interactive_call: Phone,
  flashcard: BookOpen,
  icp_profile_highlight: BookOpen,
  signal_match: MessageSquare,
  phrase_picker: MessageSquare,
  reflection: MessageSquare,
  debrief: MessageSquare,
  module_intro: BookOpen,
  concept: BookOpen,
  checkpoint: MessageSquare,
  good_bad: MessageSquare,
  roleplay: Phone,
};

const BLOCK_LABELS: Record<string, string> = {
  reading: 'Reading',
  inline_quiz: 'Quiz',
  inline_call: 'Practice Call',
  intro: 'Introduction',
  read: 'Intel',
  key_takeaway: 'Key Takeaway',
  game_plan: 'Game Plan',
  quiz: 'Checkpoint',
  quick_answer: 'Quick Answer',
  interactive_call: 'Practice Call',
  flashcard: 'Flashcard',
  icp_profile_highlight: 'ICP Profile',
  signal_match: 'Signal Match',
  phrase_picker: 'Phrase Picker',
  reflection: 'Reflection',
  debrief: 'Debrief',
  module_intro: 'Introduction',
  concept: 'Read',
  checkpoint: 'Checkpoint',
  good_bad: 'Game Plan',
  roleplay: 'Practice Call',
};

export function PreviewContentBlock({ block }: PreviewContentBlockProps) {
  const content = block.content as Record<string, unknown> | null;
  const Icon = BLOCK_ICONS[block.block_type] ?? BookOpen;
  const blockLabel = BLOCK_LABELS[block.block_type] ?? block.block_type;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-xl border border-border bg-card p-6"
    >
      {/* Block type badge */}
      <div className="flex items-center gap-2 mb-4">
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-muted text-xs font-medium text-muted-foreground">
          <Icon className="w-3.5 h-3.5" />
          {blockLabel}
        </div>
      </div>

      {/* Title */}
      {block.title && (
        <h4 className="text-base font-semibold text-foreground mb-3">
          {block.title}
        </h4>
      )}

      {/* Content based on type */}
      {block.block_type === 'reading' && (
        <ReadingPreview content={content} />
      )}
      {block.block_type === 'inline_quiz' && (
        <QuizPreview content={content} />
      )}
      {(block.block_type === 'inline_call' || block.block_type === 'interactive_call' || block.block_type === 'roleplay') && (
        <CallPreview content={content} />
      )}
      {!['reading', 'inline_quiz', 'inline_call', 'interactive_call', 'roleplay'].includes(block.block_type) && (
        <div className="text-sm text-muted-foreground italic">
          {content && Object.keys(content).length > 0 ? 'Content configured.' : 'No content available.'}
        </div>
      )}
    </motion.div>
  );
}

function ReadingPreview({ content }: { content: Record<string, unknown> | null }) {
  const htmlContent = content?.html as string | undefined;
  const markdownContent = content?.markdown as string | undefined;
  const textContent = content?.text as string | undefined;

  if (htmlContent) {
    return (
      <div
        className="prose prose-sm max-w-none text-foreground prose-headings:text-foreground prose-p:text-muted-foreground prose-strong:text-foreground prose-a:text-primary"
        dangerouslySetInnerHTML={{ __html: htmlContent }}
      />
    );
  }

  if (markdownContent) {
    return (
      <div className="prose prose-sm max-w-none prose-headings:font-bold prose-h2:text-xl prose-h2:mt-6 prose-h2:mb-3 prose-h3:text-lg prose-h3:mt-4 prose-h3:mb-2 prose-p:text-muted-foreground prose-strong:text-foreground prose-strong:font-semibold prose-a:text-primary prose-ul:list-disc prose-ul:pl-5 prose-ol:list-decimal prose-ol:pl-5 prose-li:text-muted-foreground">
        <ReactMarkdown>{markdownContent}</ReactMarkdown>
      </div>
    );
  }

  if (textContent) {
    return (
      <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
        {textContent}
      </div>
    );
  }

  return (
    <div className="text-sm text-muted-foreground italic">
      No content available.
    </div>
  );
}

function QuizPreview({ content }: { content: Record<string, unknown> | null }) {
  // Handle single-question inline quiz format (question, options, correct_index)
  const singleQuestion = content?.question as string | undefined;
  const options = content?.options as string[] | undefined;
  const correctIndex = content?.correct_index as number | undefined;
  const explanation = content?.explanation as string | undefined;

  if (singleQuestion && options && options.length > 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium text-foreground">{singleQuestion}</p>
        <div className="flex flex-col gap-1.5 pl-4">
          {options.map((option, idx) => (
            <div
              key={idx}
              className={cn(
                'flex items-center gap-2 text-sm',
                idx === correctIndex
                  ? 'text-success font-medium'
                  : 'text-muted-foreground'
              )}
            >
              <div
                className={cn(
                  'w-3 h-3 rounded-full border',
                  idx === correctIndex
                    ? 'border-success bg-success/20'
                    : 'border-muted-foreground/30'
                )}
              />
              {option}
              {idx === correctIndex && (
                <span className="text-xs text-success">(correct)</span>
              )}
            </div>
          ))}
        </div>
        {explanation && (
          <p className="text-xs text-muted-foreground mt-2 pl-4 border-l-2 border-muted">
            {explanation}
          </p>
        )}
      </div>
    );
  }

  // Handle multi-question format (questions array)
  const questions = content?.questions as Array<{
    question: string;
    options: string[];
    correct_index?: number;
    correct_answer?: string;
  }> | undefined;

  if (questions && questions.length > 0) {
    return (
      <div className="flex flex-col gap-4">
        {questions.map((q, idx) => (
          <div key={idx} className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">
              {idx + 1}. {q.question}
            </p>
            <div className="flex flex-col gap-1.5 pl-4">
              {q.options.map((option, optIdx) => {
                const isCorrect = q.correct_index !== undefined
                  ? optIdx === q.correct_index
                  : option === q.correct_answer;
                return (
                  <div
                    key={optIdx}
                    className={cn(
                      'flex items-center gap-2 text-sm',
                      isCorrect ? 'text-success font-medium' : 'text-muted-foreground'
                    )}
                  >
                    <div
                      className={cn(
                        'w-3 h-3 rounded-full border',
                        isCorrect ? 'border-success bg-success/20' : 'border-muted-foreground/30'
                      )}
                    />
                    {option}
                    {isCorrect && <span className="text-xs text-success">(correct)</span>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="text-sm text-muted-foreground italic">
      No quiz questions configured.
    </div>
  );
}

function CallPreview({ content }: { content: Record<string, unknown> | null }) {
  const scenario = content?.scenario as string | undefined;
  const objectives = content?.objectives as string[] | undefined;
  const personaName = content?.persona_name as string | undefined;

  return (
    <div className="flex flex-col gap-3">
      {personaName && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Persona:</span>
          <span className="text-sm font-medium text-foreground">{personaName}</span>
        </div>
      )}
      {scenario && (
        <div>
          <span className="text-xs text-muted-foreground block mb-1">Scenario:</span>
          <p className="text-sm text-foreground">{scenario}</p>
        </div>
      )}
      {objectives && objectives.length > 0 && (
        <div>
          <span className="text-xs text-muted-foreground block mb-1">Objectives:</span>
          <ul className="list-disc list-inside text-sm text-foreground space-y-0.5">
            {objectives.map((obj, i) => (
              <li key={i}>{obj}</li>
            ))}
          </ul>
        </div>
      )}
      {!scenario && !objectives && !personaName && (
        <div className="text-sm text-muted-foreground italic">
          Call scenario not configured.
        </div>
      )}
    </div>
  );
}
