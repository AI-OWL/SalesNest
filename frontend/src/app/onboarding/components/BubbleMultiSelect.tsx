'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

interface BubbleMultiSelectProps {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  allowOther?: boolean;
  otherPlaceholder?: string;
}

export function BubbleMultiSelect({
  options,
  selected,
  onChange,
  allowOther = false,
  otherPlaceholder = 'Other...',
}: BubbleMultiSelectProps) {
  const [otherValue, setOtherValue] = useState('');

  function toggle(option: string) {
    if (selected.includes(option)) {
      onChange(selected.filter((s) => s !== option));
    } else {
      onChange([...selected, option]);
    }
  }

  function addOther() {
    const trimmed = otherValue.trim();
    if (trimmed && !selected.includes(trimmed)) {
      onChange([...selected, trimmed]);
      setOtherValue('');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isSelected = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              onClick={() => toggle(option)}
            >
              <Badge
                variant={isSelected ? 'default' : 'outline'}
                size="lg"
                className={`cursor-pointer transition-all duration-150 active:scale-95 ${
                  !isSelected ? 'hover:border-primary/50 hover:bg-primary/5' : ''
                }`}
              >
                {option}
              </Badge>
            </button>
          );
        })}
      </div>
      {allowOther && (
        <div className="flex gap-2">
          <Input
            value={otherValue}
            onChange={(e) => setOtherValue(e.target.value)}
            placeholder={otherPlaceholder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addOther();
              }
            }}
            className="flex-1"
          />
          <button
            type="button"
            onClick={addOther}
            disabled={!otherValue.trim()}
            className="text-sm text-primary hover:underline disabled:opacity-50"
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
}
