'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  PlaygroundConfirmedScenario,
  PlaygroundScenarioDraft,
} from '@/features/training/api/playgroundScenarioDraft';
import { cn } from '@/lib/utils';
import { DIALOG_TITLE } from '@/components/overview/huddleUi';

type DraftEdits = {
  title: string;
  description: string;
  personaName: string;
  openingLine: string;
  situationBrief: string;
  userNotes: string;
  objectionsText: string;
  included: boolean;
};

type DocumentScenarioReviewDialogProps = {
  drafts: PlaygroundScenarioDraft[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (confirmed: PlaygroundConfirmedScenario[]) => Promise<void>;
  confirming: boolean;
  confirmLabel?: string;
  confirmingLabel?: string;
  dialogTitle?: string;
};

function editsFromDraft(draft: PlaygroundScenarioDraft): DraftEdits {
  return {
    title: draft.title,
    description: draft.description ?? '',
    personaName: draft.persona_name,
    openingLine: draft.opening_line ?? '',
    situationBrief: draft.situation_brief ?? '',
    userNotes: draft.user_notes ?? '',
    objectionsText: draft.objection_patterns.join('\n'),
    included: true,
  };
}

function buildPracticePrompt(draft: PlaygroundScenarioDraft, edits: DraftEdits): string {
  const objectionLines = edits.objectionsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const parts = [
    edits.userNotes.trim() ? `User's scenario description:\n${edits.userNotes.trim()}` : '',
    draft.practice_prompt?.trim() || '',
    edits.title.trim(),
    edits.description.trim(),
    edits.situationBrief.trim(),
    edits.openingLine.trim() ? `Opening line: ${edits.openingLine.trim()}` : '',
    objectionLines.length ? `Objections: ${objectionLines.join('; ')}` : '',
    draft.document_summary?.trim() ? `From document: ${draft.document_summary.trim()}` : '',
  ].filter(Boolean);
  const deduped: string[] = [];
  for (const part of parts) {
    if (!deduped.length || deduped[deduped.length - 1] !== part) deduped.push(part);
  }
  return deduped.join('\n\n').slice(0, 8000);
}

function toConfirmed(
  draft: PlaygroundScenarioDraft,
  edits: DraftEdits,
): PlaygroundConfirmedScenario {
  const objection_patterns = edits.objectionsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 12);
  const disc = draft.persona_disc_type;
  const persona_disc_type =
    disc === 'D' || disc === 'I' || disc === 'S' || disc === 'C' ? disc : null;
  const practicePrompt = buildPracticePrompt(draft, edits);
  return {
    title: edits.title.trim() || draft.title,
    description: edits.description.trim() || null,
    persona_name: edits.personaName.trim() || draft.persona_name,
    persona_disc_type,
    difficulty: draft.difficulty,
    opening_line: edits.openingLine.trim() || null,
    situation_brief: edits.situationBrief.trim() || null,
    objection_patterns,
    user_notes: edits.userNotes.trim() || null,
    document_summary: draft.document_summary,
    practice_prompt: practicePrompt.trim().length >= 10 ? practicePrompt : draft.practice_prompt,
    system_prompt: draft.system_prompt,
    background: draft.background,
    tone: draft.tone,
    gender: draft.gender,
    industry: draft.industry,
    source: draft.source,
  };
}

export function DocumentScenarioReviewDialog({
  drafts,
  open,
  onOpenChange,
  onConfirm,
  confirming,
  confirmLabel = 'Start practice call',
  confirmingLabel = 'Starting…',
  dialogTitle = 'Review scenario',
}: DocumentScenarioReviewDialogProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [edits, setEdits] = useState<DraftEdits[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (!drafts.length) {
      setEdits([]);
      setActiveIndex(0);
      return;
    }
    setEdits(drafts.map(editsFromDraft));
    setActiveIndex(0);
  }, [drafts]);

  const draft = drafts[activeIndex] ?? null;
  const current = edits[activeIndex] ?? null;
  const includedCount = edits.filter((e) => e.included).length;
  const multi = drafts.length > 1;
  const isFirst = activeIndex === 0;
  const isLast = activeIndex >= drafts.length - 1;

  const updateCurrent = (patch: Partial<DraftEdits>) => {
    setEdits((prev) =>
      prev.map((item, idx) => (idx === activeIndex ? { ...item, ...patch } : item)),
    );
  };

  const confirmButtonLabel = useMemo(() => {
    if (!multi) return confirmLabel;
    if (includedCount <= 1) return confirmLabel;
    if (confirmLabel.toLowerCase().includes('create')) {
      return `Create ${includedCount} scenarios`;
    }
    return confirmLabel;
  }, [multi, includedCount, confirmLabel]);

  if (!drafts.length || !draft || !current) return null;

  const handleConfirm = async () => {
    const rows = drafts
      .map((d, idx) => ({ draft: d, edit: edits[idx], idx }))
      .filter((row) => row.edit?.included);
    if (!rows.length) return;
    setError(null);
    try {
      await onConfirm(rows.map((row) => toConfirmed(row.draft, row.edit)));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Try again.';
      // `created` counts the leading scenarios saved before the failure; skip them on retry.
      const created = (err as { created?: number } | null)?.created ?? 0;
      if (created > 0) {
        const done = new Set(rows.slice(0, created).map((row) => row.idx));
        setEdits((prev) => prev.map((e, idx) => (done.has(idx) ? { ...e, included: false } : e)));
      }
      if (rows[created]) setActiveIndex(rows[created].idx);
      setError(created > 0 ? `${message} (${created} created before this one.)` : message);
    }
  };

  const canConfirm =
    includedCount > 0 &&
    edits.every((e) => !e.included || (e.title.trim() && e.personaName.trim()));

  const filename = drafts.find((d) => d.filename)?.filename ?? draft.filename;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent placement="right" className="sn-coaching">
        <DialogHeader className="shrink-0 space-y-1 px-6 pb-1 pt-5 text-left">
          <DialogTitle className={cn(DIALOG_TITLE, 'pr-8')}>
            {multi ? 'Review scenarios' : dialogTitle}
          </DialogTitle>
          <p className="text-sn-sm text-[color:var(--t3)]">
            {multi ? (
              <>
                <span className="font-medium text-[color:var(--t2)]">
                  Scenario {activeIndex + 1} of {drafts.length}
                </span>
                {filename ? <span> · {filename}</span> : null}
              </>
            ) : (
              filename || 'Edit details before continuing'
            )}
          </p>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-4">
          {multi ? (
            <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-[color:var(--s3)]/55 px-3.5 py-3">
              <input
                type="checkbox"
                checked={current.included}
                onChange={(e) => updateCurrent({ included: e.target.checked })}
                className="size-4 accent-[color:var(--blue)]"
              />
              <span className="text-sn-sm leading-snug text-[color:var(--t2)]">
                Include this scenario when creating
              </span>
            </label>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field
              label="Title"
              value={current.title}
              onChange={(v) => updateCurrent({ title: v })}
            />
            <Field
              label="Prospect name"
              value={current.personaName}
              onChange={(v) => updateCurrent({ personaName: v })}
            />
          </div>
          <Field
            label="Situation"
            value={current.situationBrief || current.description}
            onChange={(v) => updateCurrent({ situationBrief: v, description: v })}
            multiline
          />
          <Field
            label="Opening line"
            value={current.openingLine}
            onChange={(v) => updateCurrent({ openingLine: v })}
          />
          <Field
            label="Objections"
            value={current.objectionsText}
            onChange={(v) => updateCurrent({ objectionsText: v })}
            multiline
            hint="One per line"
          />
          <Field
            label="Notes"
            value={current.userNotes}
            onChange={(v) => updateCurrent({ userNotes: v })}
            multiline
          />
        </div>

        <div className="sticky bottom-0 shrink-0 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-4">
          {error ? (
            <p className="mb-3 text-sn-xs text-[color:var(--r)]" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            {multi && !isFirst ? (
              <button
                type="button"
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                disabled={confirming}
                className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sn-sm font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-50"
              >
                <ChevronLeft className="size-4" aria-hidden />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                disabled={confirming}
                className="inline-flex h-10 items-center justify-center rounded-xl px-4 text-sn-sm font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-50"
              >
                Cancel
              </button>
            )}

            <div className="flex-1" />

            {multi && !isLast ? (
              <button
                type="button"
                onClick={() => setActiveIndex((i) => Math.min(drafts.length - 1, i + 1))}
                disabled={confirming}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                Next
                <ChevronRight className="size-4" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={confirming || !canConfirm}
                className="inline-flex h-10 min-w-[140px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {confirming ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                    {confirmingLabel}
                  </>
                ) : (
                  confirmButtonLabel
                )}
              </button>
            )}
          </div>

          {multi ? (
            <p className="mt-2.5 text-center text-sn-xs text-[color:var(--t3)]">
              {includedCount} of {drafts.length} selected
              {!isLast ? ' · Continue to review the rest' : ''}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  value,
  onChange,
  multiline,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  hint?: string;
}) {
  const className =
    'mt-1.5 w-full rounded-xl border border-transparent bg-[color:var(--s3)] px-3.5 py-2.5 text-sn-sm text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] focus:bg-[color:var(--s2)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]';

  return (
    <label className="block">
      <span className="text-sn-xs font-medium text-[color:var(--t2)]">
        {label}
        {hint ? <span className="font-normal text-[color:var(--t3)]"> · {hint}</span> : null}
      </span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className={cn(className, 'min-h-[76px] resize-y leading-relaxed')}
        />
      ) : (
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className={className} />
      )}
    </label>
  );
}
