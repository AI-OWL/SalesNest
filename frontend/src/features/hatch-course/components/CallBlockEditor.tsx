'use client';

import { Plus, Trash2, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface CallContent {
  scenario: string;
  persona_config: Record<string, any>;
  duration_seconds: number;
  objectives: string[];
}

interface CallBlockEditorProps {
  content: CallContent;
  onChange: (content: CallContent) => void;
  isMilestone?: boolean;
}

const DISC_TYPES = [
  { value: 'D', label: 'D - Dominance' },
  { value: 'I', label: 'I - Influence' },
  { value: 'S', label: 'S - Steadiness' },
  { value: 'C', label: 'C - Conscientiousness' },
];

export function CallBlockEditor({
  content,
  onChange,
  isMilestone = false,
}: CallBlockEditorProps) {
  const persona = content.persona_config ?? {};

  const updateField = <K extends keyof CallContent>(
    key: K,
    value: CallContent[K],
  ) => {
    onChange({ ...content, [key]: value });
  };

  const updatePersona = (key: string, value: string) => {
    onChange({
      ...content,
      persona_config: { ...persona, [key]: value },
    });
  };

  const updateObjective = (index: number, value: string) => {
    const updated = [...content.objectives];
    updated[index] = value;
    updateField('objectives', updated);
  };

  const addObjective = () => {
    updateField('objectives', [...content.objectives, '']);
  };

  const removeObjective = (index: number) => {
    updateField(
      'objectives',
      content.objectives.filter((_, i) => i !== index),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-2 text-foreground">
        <Phone className="w-5 h-5 text-primary" />
        <span className="text-sm font-semibold">
          {isMilestone ? 'Milestone Call' : 'Inline Call Practice'}
        </span>
      </div>

      {/* Scenario */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">
          Scenario Description
        </label>
        <EditorExpandableTextarea
          value={content.scenario}
          onChange={(e) => updateField('scenario', e.target.value)}
          placeholder="Describe the call scenario the rep will practice..."
          rows={4}
          className="w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-y"
          modalTitle="Scenario description"
        />
      </div>

      {/* Persona Config */}
      <div className="space-y-3">
        <label className="text-sm font-medium text-foreground">
          Persona Configuration
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Name</label>
            <Input
              value={(persona.name as string) ?? ''}
              onChange={(e) => updatePersona('name', e.target.value)}
              placeholder="e.g. Sarah Johnson"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Role</label>
            <Input
              value={(persona.role as string) ?? ''}
              onChange={(e) => updatePersona('role', e.target.value)}
              placeholder="e.g. VP of Sales"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">DISC Type</label>
            <Select
              value={(persona.disc_type as string) ?? ''}
              onValueChange={(val) => updatePersona('disc_type', val)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select DISC type" />
              </SelectTrigger>
              <SelectContent>
                {DISC_TYPES.map((disc) => (
                  <SelectItem key={disc.value} value={disc.value}>
                    {disc.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Industry</label>
            <Input
              value={(persona.industry as string) ?? ''}
              onChange={(e) => updatePersona('industry', e.target.value)}
              placeholder="e.g. SaaS / Healthcare"
            />
          </div>
        </div>
      </div>

      {/* Duration */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">
          Duration (seconds)
        </label>
        <Input
          type="number"
          min={30}
          max={1800}
          value={content.duration_seconds}
          onChange={(e) =>
            updateField('duration_seconds', parseInt(e.target.value) || 0)
          }
          className="max-w-[160px]"
        />
      </div>

      {/* Objectives */}
      <div className="space-y-3">
        <label className="text-sm font-medium text-foreground">
          Objectives
        </label>
        {content.objectives.map((objective, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              value={objective}
              onChange={(e) => updateObjective(index, e.target.value)}
              placeholder={`Objective ${index + 1}`}
              className="flex-1"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => removeObjective(index)}
              title="Remove objective"
            >
              <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addObjective}
        >
          <Plus className="w-4 h-4" />
          Add Objective
        </Button>
      </div>

      {/* Milestone-specific fields */}
      {isMilestone && (
        <div className="space-y-4 rounded-lg border border-border-strong bg-surface-alt p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Milestone Settings
          </p>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Pass Criteria
            </label>
            <EditorExpandableTextarea
              value={(persona.pass_criteria as string) ?? ''}
              onChange={(e) => updatePersona('pass_criteria', e.target.value)}
              placeholder="Describe what the rep must demonstrate to pass..."
              rows={3}
              className="w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-200 resize-y"
              modalTitle="Pass criteria"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Max Attempts
            </label>
            <Input
              type="number"
              min={1}
              max={10}
              value={(persona.max_attempts as number) ?? 3}
              onChange={(e) =>
                updatePersona('max_attempts', e.target.value)
              }
              className="max-w-[120px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
