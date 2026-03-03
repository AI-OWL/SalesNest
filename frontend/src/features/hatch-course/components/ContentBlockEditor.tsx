'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ReadingBlockEditor } from './ReadingBlockEditor';
import { QuizBlockEditor } from './QuizBlockEditor';
import { CallBlockEditor } from './CallBlockEditor';
import { IntroBlockEditor } from './IntroBlockEditor';
import { ReadBlockEditor } from './ReadBlockEditor';
import { GamePlanBlockEditor } from './GamePlanBlockEditor';
import { KeyTakeawayBlockEditor } from './KeyTakeawayBlockEditor';
import { QuickAnswerBlockEditor } from './QuickAnswerBlockEditor';
import { FlashcardBlockEditor } from './FlashcardBlockEditor';
import { IcpProfileHighlightBlockEditor } from './IcpProfileHighlightBlockEditor';
import { SignalMatchBlockEditor } from './SignalMatchBlockEditor';
import { PhrasePickerBlockEditor } from './PhrasePickerBlockEditor';
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore';

interface ContentBlockEditorProps {
  block: ContentBlock;
  moduleId: string;
  courseId: string;
}

const BLOCK_TYPE_LABELS: Record<string, string> = {
  reading: 'Reading',
  inline_quiz: 'Quiz',
  inline_call: 'Call Practice',
  intro: 'Introduction',
  read: 'Intel',
  key_takeaway: 'Key Takeaway',
  game_plan: 'Game Plan',
  quiz: 'Checkpoint',
  quick_answer: 'Quick Answer',
  interactive_call: 'Call Practice',
  flashcard: 'Flashcard',
  icp_profile_highlight: 'ICP Profile',
  signal_match: 'Signal Match',
  phrase_picker: 'Phrase Picker',
  reflection: 'Reflection',
  debrief: 'Debrief',
};

const BLOCK_TYPE_VARIANTS: Record<string, 'default' | 'secondary' | 'accent'> = {
  reading: 'default',
  inline_quiz: 'secondary',
  inline_call: 'accent',
  intro: 'default',
  read: 'default',
  key_takeaway: 'secondary',
  game_plan: 'secondary',
  quiz: 'secondary',
  quick_answer: 'secondary',
  interactive_call: 'accent',
  flashcard: 'secondary',
  icp_profile_highlight: 'secondary',
  signal_match: 'secondary',
  phrase_picker: 'secondary',
  reflection: 'default',
  debrief: 'default',
};

export function ContentBlockEditor({
  block,
  moduleId,
  courseId,
}: ContentBlockEditorProps) {
  const { updateContentBlock, deleteContentBlock } = useHatchCourseStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const blockType: string = (block as { block_type: string }).block_type;

  const handleUpdate = (content: any) => {
    updateContentBlock(moduleId, block.id, { content });
  };

  const handleDeleteClick = () => {
    if (confirmDelete) {
      deleteContentBlock(moduleId, block.id);
    } else {
      setConfirmDelete(true);
    }
  };

  const handleCancelDelete = () => {
    setConfirmDelete(false);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <Badge variant={BLOCK_TYPE_VARIANTS[blockType] ?? 'default'}>
            {BLOCK_TYPE_LABELS[blockType] ?? blockType}
          </Badge>

          <div className="flex items-center gap-2">
            {confirmDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCancelDelete}
              >
                Cancel
              </Button>
            )}
            <Button
              type="button"
              variant={confirmDelete ? 'destructive' : 'ghost'}
              size="sm"
              onClick={handleDeleteClick}
            >
              <Trash2 className="w-4 h-4" />
              {confirmDelete ? 'Confirm Delete' : 'Delete'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {block.block_type === 'reading' && (
          <ReadingBlockEditor
            content={{
              markdown: (block.content as any)?.markdown ?? '',
            }}
            onChange={handleUpdate}
          />
        )}

        {block.block_type === 'inline_quiz' && (
          <QuizBlockEditor
            content={{
              question: (block.content as any)?.question ?? '',
              options: (block.content as any)?.options ?? ['', ''],
              correct_index: (block.content as any)?.correct_index ?? 0,
              explanation: (block.content as any)?.explanation ?? '',
            }}
            onChange={handleUpdate}
          />
        )}

        {block.block_type === 'inline_call' && (
          <CallBlockEditor
            content={{
              scenario: (block.content as any)?.scenario ?? '',
              persona_config: (block.content as any)?.persona_config ?? {},
              duration_seconds:
                (block.content as any)?.duration_seconds ?? 300,
              objectives: (block.content as any)?.objectives ?? [],
            }}
            onChange={handleUpdate}
          />
        )}

        {blockType === 'intro' && (
          <IntroBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'read' && (
          <ReadBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'game_plan' && (
          <GamePlanBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'key_takeaway' && (
          <KeyTakeawayBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'quick_answer' && (
          <QuickAnswerBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'flashcard' && (
          <FlashcardBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'icp_profile_highlight' && (
          <IcpProfileHighlightBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'signal_match' && (
          <SignalMatchBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}

        {blockType === 'phrase_picker' && (
          <PhrasePickerBlockEditor
            content={(block.content as Record<string, unknown>) ?? {}}
            onChange={(c) => handleUpdate(c)}
          />
        )}
      </CardContent>
    </Card>
  );
}
