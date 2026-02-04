'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ReadingBlockEditor } from './ReadingBlockEditor';
import { QuizBlockEditor } from './QuizBlockEditor';
import { CallBlockEditor } from './CallBlockEditor';
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore';

interface ContentBlockEditorProps {
  block: ContentBlock;
  moduleId: string;
  courseId: string;
}

const BLOCK_TYPE_LABELS: Record<ContentBlock['block_type'], string> = {
  reading: 'Reading',
  inline_quiz: 'Quiz',
  inline_call: 'Call Practice',
};

const BLOCK_TYPE_VARIANTS: Record<
  ContentBlock['block_type'],
  'default' | 'secondary' | 'accent'
> = {
  reading: 'default',
  inline_quiz: 'secondary',
  inline_call: 'accent',
};

export function ContentBlockEditor({
  block,
  moduleId,
  courseId,
}: ContentBlockEditorProps) {
  const { updateContentBlock, deleteContentBlock } = useHatchCourseStore();
  const [confirmDelete, setConfirmDelete] = useState(false);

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
          <Badge variant={BLOCK_TYPE_VARIANTS[block.block_type]}>
            {BLOCK_TYPE_LABELS[block.block_type]}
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
      </CardContent>
    </Card>
  );
}
