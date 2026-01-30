'use client';

import { useState } from 'react';
import { Eye, Edit3 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ReadingBlockEditorProps {
  content: { markdown: string };
  onChange: (content: { markdown: string }) => void;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function ReadingBlockEditor({
  content,
  onChange,
}: ReadingBlockEditorProps) {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');

  const wordCount = countWords(content.markdown);

  return (
    <div className="space-y-3">
      {/* Mode toggle */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant={mode === 'edit' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setMode('edit')}
        >
          <Edit3 className="w-4 h-4" />
          Edit
        </Button>
        <Button
          type="button"
          variant={mode === 'preview' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setMode('preview')}
        >
          <Eye className="w-4 h-4" />
          Preview
        </Button>
      </div>

      {/* Editor / Preview */}
      {mode === 'edit' ? (
        <textarea
          value={content.markdown}
          onChange={(e) => onChange({ markdown: e.target.value })}
          placeholder="Write your reading content in markdown..."
          rows={14}
          className="w-full rounded-lg border-2 border-border bg-background px-4 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-y"
        />
      ) : (
        <div className="min-h-[200px] rounded-lg border-2 border-border bg-surface-alt px-4 py-3">
          {content.markdown.trim() ? (
            <div
              className="prose prose-sm max-w-none text-foreground prose-headings:text-foreground prose-p:text-muted-foreground prose-strong:text-foreground prose-a:text-primary"
              dangerouslySetInnerHTML={{
                __html: content.markdown
                  .replace(/^### (.+)$/gm, '<h3>$1</h3>')
                  .replace(/^## (.+)$/gm, '<h2>$1</h2>')
                  .replace(/^# (.+)$/gm, '<h1>$1</h1>')
                  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                  .replace(/\*(.+?)\*/g, '<em>$1</em>')
                  .replace(/`(.+?)`/g, '<code>$1</code>')
                  .replace(/\n/g, '<br />'),
              }}
            />
          ) : (
            <p className="text-sm text-muted-foreground italic">
              Nothing to preview yet.
            </p>
          )}
        </div>
      )}

      {/* Word count */}
      <p className="text-xs text-muted-foreground text-right">
        {wordCount} {wordCount === 1 ? 'word' : 'words'}
      </p>
    </div>
  );
}
