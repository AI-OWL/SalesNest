'use client';

import { useState } from 'react';
import { Building2, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { EntityTag, EntityTagType } from '@/features/deal-feed/api';
import { ToolButton } from '@/features/deal-feed/components/FormatTools';
import { MAX_ENTITY_TAG_CHARS, MAX_ENTITY_TAGS, addEntityTag } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

/** Toolbar button that opens a small form for company/domain tags. Chips render with the draft. */
export function EntityTagPicker({
  tags,
  onChange,
  disabled,
}: {
  tags: EntityTag[];
  onChange: (tags: EntityTag[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [entityType, setEntityType] = useState<EntityTagType>('company');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const full = tags.length >= MAX_ENTITY_TAGS;

  function add() {
    const result = addEntityTag(tags, { entity_type: entityType, entity_id: draft });
    if (result.error) {
      setError(flockCopy.entityTagErrors[result.error]);
      return;
    }
    onChange(result.tags);
    setDraft('');
    setError(null);
    if (result.tags.length >= MAX_ENTITY_TAGS) setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <PopoverTrigger asChild>
        <ToolButton label={flockCopy.tagButton} disabled={disabled || full} active={open}>
          <Building2 className="size-[18px]" aria-hidden />
        </ToolButton>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 gap-3 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-3 shadow-xl ring-0"
      >
        <p className="text-sm font-semibold text-[color:var(--t1)]">{flockCopy.entityTagLabel}</p>
        <div className="flex rounded-full bg-[color:var(--s4)] p-0.5" role="radiogroup" aria-label={flockCopy.entityTagLabel}>
          {(['company', 'domain'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={entityType === kind}
              className={cn(
                'flex-1 rounded-full px-3 py-1 text-sm font-medium transition-colors',
                entityType === kind
                  ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                  : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
              )}
              onClick={() => setEntityType(kind)}
            >
              {flockCopy.entityTypes[kind]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            value={draft}
            autoFocus
            maxLength={MAX_ENTITY_TAG_CHARS}
            placeholder={flockCopy.entityTagPlaceholder}
            aria-label={flockCopy.entityTagLabel}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
            className="min-w-0 flex-1 rounded-full border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-1.5 text-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
          />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={add}
            className="rounded-full bg-[color:var(--blue)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {flockCopy.entityTagAdd}
          </button>
        </div>
        <p className={cn('text-xs', error ? 'text-[color:var(--r)]' : 'text-[color:var(--t3)]')} role={error ? 'alert' : undefined}>
          {error ?? flockCopy.entityTagHint}
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** A removable pill used for Win Tags and company/domain tags on the draft. */
export function DraftChip({
  label,
  onRemove,
  disabled,
  tone = 'teal',
}: {
  label: string;
  onRemove: () => void;
  disabled?: boolean;
  tone?: 'teal' | 'blue';
}) {
  return (
    <li
      className={cn(
        'inline-flex items-center gap-1 rounded-full border py-0.5 pl-2.5 pr-1 text-xs font-semibold',
        tone === 'teal'
          ? 'border-[color:var(--sn-teal-border)] bg-[color:var(--sn-teal-soft)] text-[color:var(--sn-teal)]'
          : 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]',
      )}
    >
      {label}
      <button
        type="button"
        disabled={disabled}
        aria-label={flockCopy.removeChip(label)}
        className="rounded-full p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
        onClick={onRemove}
      >
        <X className="size-3" aria-hidden />
      </button>
    </li>
  );
}
