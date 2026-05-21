'use client';

import { useState } from 'react';
import { Sparkles, Edit3, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { ScaffoldingModule } from './InlineModuleCard';

type EditTab = 'ai' | 'manual';

interface InlineModuleEditorProps {
  module: ScaffoldingModule;
  moduleIndex: number;
  onAiEdit: (instruction: string, moduleIndex: number) => Promise<void>;
  onManualEdit: (updates: Partial<ScaffoldingModule>, moduleIndex: number) => void;
  aiLoading?: boolean;
  className?: string;
}

const AI_SUGGESTIONS = [
  'Add more discovery questions',
  'Focus on objection handling',
  'Include role-play scenarios',
  'Add competitive positioning',
];

export function InlineModuleEditor({
  module,
  moduleIndex,
  onAiEdit,
  onManualEdit,
  aiLoading = false,
  className,
}: InlineModuleEditorProps) {
  const [activeTab, setActiveTab] = useState<EditTab>('ai');
  const [aiInstruction, setAiInstruction] = useState('');
  const [editedTitle, setEditedTitle] = useState(module.title);
  const [editedDescription, setEditedDescription] = useState(module.description);

  const handleApplyAi = async () => {
    if (!aiInstruction.trim()) return;
    await onAiEdit(aiInstruction.trim(), moduleIndex);
    setAiInstruction('');
  };

  const handleSaveManual = () => {
    onManualEdit(
      {
        title: editedTitle,
        description: editedDescription,
      },
      moduleIndex
    );
  };

  const hasManualChanges =
    editedTitle !== module.title || editedDescription !== module.description;

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab('ai')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors',
            'border-b-2 -mb-px',
            activeTab === 'ai'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          <Sparkles className="w-4 h-4" />
          Hatch Edit
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('manual')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors',
            'border-b-2 -mb-px',
            activeTab === 'manual'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          <Edit3 className="w-4 h-4" />
          Manual Edit
        </button>
      </div>

      {activeTab === 'ai' && (
        <div className="space-y-3">
          <textarea
            value={aiInstruction}
            onChange={(e) => setAiInstruction(e.target.value)}
            placeholder="Describe the changes you want to make to this module..."
            rows={3}
            disabled={aiLoading}
            className={cn(
              'w-full rounded-lg border border-border bg-background px-3 py-2',
              'text-sm text-foreground placeholder:text-muted-foreground',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary',
              'resize-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
            )}
          />
          <div className="flex flex-wrap gap-2">
            {AI_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setAiInstruction(suggestion)}
                disabled={aiLoading}
                className="rounded-full border border-border/70 bg-card px-2.5 py-1 text-xs text-muted-foreground transition-all hover:border-primary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <Button
            onClick={handleApplyAi}
            disabled={!aiInstruction.trim() || aiLoading}
            size="sm"
            className="gap-2"
          >
            {aiLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Applying...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Apply with Hatch
              </>
            )}
          </Button>
        </div>
      )}

      {activeTab === 'manual' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Module Title
            </label>
            <input
              type="text"
              value={editedTitle}
              onChange={(e) => setEditedTitle(e.target.value)}
              className={cn(
                'w-full rounded-lg border border-border bg-background px-3 py-2',
                'text-sm text-foreground placeholder:text-muted-foreground',
                'focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary',
                'transition-colors'
              )}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Description
            </label>
            <textarea
              value={editedDescription}
              onChange={(e) => setEditedDescription(e.target.value)}
              rows={3}
              className={cn(
                'w-full rounded-lg border border-border bg-background px-3 py-2',
                'text-sm text-foreground placeholder:text-muted-foreground',
                'focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary',
                'resize-none transition-colors'
              )}
            />
          </div>
          <Button
            onClick={handleSaveManual}
            disabled={!hasManualChanges}
            size="sm"
            variant="outline"
            className="gap-2"
          >
            <Edit3 className="w-4 h-4" />
            Save Changes
          </Button>
        </div>
      )}
    </div>
  );
}
