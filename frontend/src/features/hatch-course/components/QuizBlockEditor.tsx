'use client';

import { Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

interface QuizContent {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

interface QuizBlockEditorProps {
  content: QuizContent;
  onChange: (content: QuizContent) => void;
}

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

export function QuizBlockEditor({
  content,
  onChange,
}: QuizBlockEditorProps) {
  const updateField = <K extends keyof QuizContent>(
    key: K,
    value: QuizContent[K],
  ) => {
    onChange({ ...content, [key]: value });
  };

  const updateOption = (index: number, value: string) => {
    const updated = [...content.options];
    updated[index] = value;
    onChange({ ...content, options: updated });
  };

  const addOption = () => {
    if (content.options.length >= MAX_OPTIONS) return;
    onChange({ ...content, options: [...content.options, ''] });
  };

  const removeOption = (index: number) => {
    if (content.options.length <= MIN_OPTIONS) return;
    const updated = content.options.filter((_, i) => i !== index);

    // Adjust correct_index if needed
    let newCorrectIndex = content.correct_index;
    if (index === content.correct_index) {
      newCorrectIndex = 0;
    } else if (index < content.correct_index) {
      newCorrectIndex = content.correct_index - 1;
    }

    onChange({ ...content, options: updated, correct_index: newCorrectIndex });
  };

  return (
    <div className="space-y-5">
      {/* Question */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">Question</label>
        <EditorExpandableTextarea
          value={content.question}
          onChange={(e) => updateField('question', e.target.value)}
          placeholder="Enter the quiz question..."
          rows={3}
          className="w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-y"
          modalTitle="Question"
        />
      </div>

      {/* Options */}
      <div className="space-y-3">
        <label className="text-sm font-medium text-foreground">Options</label>
        {content.options.map((option, index) => (
          <div key={index} className="flex items-center gap-2">
            {/* Radio to mark correct */}
            <button
              type="button"
              onClick={() => updateField('correct_index', index)}
              className="flex-shrink-0"
              title={
                content.correct_index === index
                  ? 'Correct answer'
                  : 'Mark as correct'
              }
            >
              <CheckCircle2
                className={`w-5 h-5 transition-colors ${
                  content.correct_index === index
                    ? 'text-success'
                    : 'text-muted-foreground/40 hover:text-muted-foreground'
                }`}
              />
            </button>

            <Input
              value={option}
              onChange={(e) => updateOption(index, e.target.value)}
              placeholder={`Option ${index + 1}`}
              className="flex-1"
            />

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => removeOption(index)}
              disabled={content.options.length <= MIN_OPTIONS}
              title="Remove option"
            >
              <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
            </Button>
          </div>
        ))}

        {content.options.length < MAX_OPTIONS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addOption}
          >
            <Plus className="w-4 h-4" />
            Add Option
          </Button>
        )}

        <p className="text-xs text-muted-foreground">
          Click the circle icon to mark the correct answer.
        </p>
      </div>

      {/* Explanation */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">
          Explanation
        </label>
        <EditorExpandableTextarea
          value={content.explanation}
          onChange={(e) => updateField('explanation', e.target.value)}
          placeholder="Explain why the correct answer is right..."
          rows={3}
          className="w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-y"
          modalTitle="Explanation"
        />
      </div>
    </div>
  );
}
