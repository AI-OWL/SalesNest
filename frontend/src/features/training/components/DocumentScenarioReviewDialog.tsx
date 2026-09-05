'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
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

type DocumentScenarioReviewDialogProps = {
  draft: PlaygroundScenarioDraft | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (confirmed: PlaygroundConfirmedScenario) => Promise<void>;
  confirming: boolean;
  confirmLabel?: string;
  confirmingLabel?: string;
  dialogTitle?: string;
};

const labelClass = 'text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]';

export function DocumentScenarioReviewDialog({
  draft,
  open,
  onOpenChange,
  onConfirm,
  confirming,
  confirmLabel = 'Start practice call',
  confirmingLabel = 'Starting…',
  dialogTitle = 'Check details before your practice call',
}: DocumentScenarioReviewDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [personaName, setPersonaName] = useState('');
  const [openingLine, setOpeningLine] = useState('');
  const [situationBrief, setSituationBrief] = useState('');
  const [userNotes, setUserNotes] = useState('');
  const [objectionsText, setObjectionsText] = useState('');

  useEffect(() => {
    if (!draft) return;
    setTitle(draft.title);
    setDescription(draft.description ?? '');
    setPersonaName(draft.persona_name);
    setOpeningLine(draft.opening_line ?? '');
    setSituationBrief(draft.situation_brief ?? '');
    setUserNotes(draft.user_notes ?? '');
    setObjectionsText(draft.objection_patterns.join('\n'));
  }, [draft]);

  const practicePrompt = useMemo(() => {
    if (!draft) return '';
    const objectionLines = objectionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    // Keep the LLM brief + original user description so confirm doesn't dilute the request.
    const parts = [
      userNotes.trim() ? `User's scenario description:\n${userNotes.trim()}` : '',
      draft.practice_prompt?.trim() || '',
      title.trim(),
      description.trim(),
      situationBrief.trim(),
      openingLine.trim() ? `Opening line: ${openingLine.trim()}` : '',
      objectionLines.length ? `Objections: ${objectionLines.join('; ')}` : '',
      draft.document_summary?.trim() ? `From document: ${draft.document_summary.trim()}` : '',
    ].filter(Boolean);
    // De-dupe consecutive identical blocks (title/description often echo practice_prompt).
    const deduped: string[] = [];
    for (const part of parts) {
      if (!deduped.length || deduped[deduped.length - 1] !== part) deduped.push(part);
    }
    return deduped.join('\n\n').slice(0, 8000);
  }, [draft, title, description, situationBrief, openingLine, userNotes, objectionsText]);

  if (!draft) return null;

  const handleConfirm = async () => {
    const objection_patterns = objectionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12);

    const disc = draft.persona_disc_type;
    const persona_disc_type =
      disc === 'D' || disc === 'I' || disc === 'S' || disc === 'C' ? disc : null;

    await onConfirm({
      title: title.trim() || draft.title,
      description: description.trim() || null,
      persona_name: personaName.trim() || draft.persona_name,
      persona_disc_type,
      difficulty: draft.difficulty,
      opening_line: openingLine.trim() || null,
      situation_brief: situationBrief.trim() || null,
      objection_patterns,
      user_notes: userNotes.trim() || null,
      document_summary: draft.document_summary,
      practice_prompt:
        practicePrompt.trim().length >= 10 ? practicePrompt : draft.practice_prompt,
      system_prompt: draft.system_prompt,
      background: draft.background,
      tone: draft.tone,
      gender: draft.gender,
      industry: draft.industry,
      source: draft.source,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className="max-h-[min(90vh,720px)] gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-2xl sm:max-w-[min(calc(100vw-1.5rem),560px)]"
      >
        <DialogHeader className="space-y-1 border-b border-[color:var(--line2)] px-6 py-5 text-left">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
            Review scenario
          </p>
          <DialogTitle className="text-[17px] font-semibold tracking-tight">
            {dialogTitle}
          </DialogTitle>
          {draft.filename ? (
            <p className="text-[12px] text-[color:var(--t2)]">
              From <span className="text-[color:var(--t1)]">{draft.filename}</span>
            </p>
          ) : null}
        </DialogHeader>

        <div className="sn-scrollbar-none max-h-[min(52vh,480px)] space-y-4 overflow-y-auto px-6 py-5">
          {draft.document_summary ? (
            <div className="rounded-xl bg-[color:var(--s3)]/70 px-4 py-3">
              <p className={labelClass}>From your document</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                {draft.document_summary}
              </p>
            </div>
          ) : null}

          <div className="rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))] px-4 py-3 ring-1 ring-[color:var(--line2)]">
            <p className={labelClass}>Preview</p>
            <p className="mt-1.5 text-[15px] font-semibold text-[color:var(--t1)]">
              {title.trim() || 'Scenario title'}
            </p>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">
              Buyer: <span className="font-medium text-[color:var(--t1)]">{personaName.trim() || '—'}</span>
            </p>
            {(situationBrief.trim() || description.trim()) ? (
              <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
                {situationBrief.trim() || description.trim()}
              </p>
            ) : null}
            {openingLine.trim() ? (
              <p className="mt-2 text-[12px] italic text-[color:var(--t3)]">
                &ldquo;{openingLine.trim()}&rdquo;
              </p>
            ) : null}
          </div>

          <Field label="Scenario title" value={title} onChange={setTitle} />
          <Field
            label="What is happening"
            value={description}
            onChange={setDescription}
            multiline
          />
          <Field label="Buyer name" value={personaName} onChange={setPersonaName} />
          <Field
            label="Opening line"
            value={openingLine}
            onChange={setOpeningLine}
            multiline
            hint="What the prospect might say first"
          />
          <Field
            label="Situation brief"
            value={situationBrief}
            onChange={setSituationBrief}
            multiline
          />
          <Field
            label="Likely objections"
            value={objectionsText}
            onChange={setObjectionsText}
            multiline
            hint="One objection per line"
          />
          <Field
            label="Your notes"
            value={userNotes}
            onChange={setUserNotes}
            multiline
            hint="Add anything else the AI buyer should know"
          />
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--line2)] px-6 py-4 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={confirming}
            className="inline-flex h-10 items-center justify-center rounded-xl px-5 text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={confirming || !title.trim() || !personaName.trim()}
            className={cn(
              'inline-flex h-10 min-w-[148px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50',
            )}
          >
            {confirming ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                {confirmingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </button>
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
    'mt-1.5 w-full rounded-xl bg-[color:var(--s3)] px-3 py-2.5 text-[13px] text-[color:var(--t1)] outline-none focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]';

  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className={cn(className, 'min-h-[80px] resize-y')}
        />
      ) : (
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className={className} />
      )}
      {hint ? <span className="mt-1 block text-[11px] text-[color:var(--t3)]">{hint}</span> : null}
    </label>
  );
}
