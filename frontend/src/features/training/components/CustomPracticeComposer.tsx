'use client';

import { useRef, useState } from 'react';
import { ArrowRight, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { WorkspaceGuidelines } from './GuidelinesNote';

const ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type CustomPracticeComposerProps = {
  disabled?: boolean;
  onStartText: (prompt: string) => Promise<void>;
  onBuildFromDocument: (input: { prompt: string; file: File }) => Promise<void>;
  /** Admin: text submit builds a reviewable scenario instead of starting a call immediately. */
  createScenarioMode?: boolean;
};

export function CustomPracticeComposer({
  disabled,
  onStartText,
  onBuildFromDocument,
  createScenarioMode = false,
}: CustomPracticeComposerProps) {
  const [value, setValue] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const hasFile = Boolean(file);
  const canSubmit = hasFile ? Boolean(file) : Boolean(value.trim());

  const handlePickFile = (picked: File | null) => {
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setError('Use PDF or Word (.pdf, .docx).');
      return;
    }
    if (picked.size > 10 * 1024 * 1024) {
      setError('File must be under 10 MB.');
      return;
    }
    setError(null);
    setFile(picked);
  };

  const handleSubmit = async () => {
    if (!canSubmit || loading || disabled) return;
    setLoading(true);
    setError(null);
    try {
      if (hasFile && file) {
        await onBuildFromDocument({ prompt: value.trim(), file });
      } else {
        await onStartText(value.trim());
      }
      setValue('');
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
        <div className="relative min-w-0 flex-1">
          <input
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSubmit();
            }}
            disabled={disabled || loading}
            placeholder="A skeptical prospect who is not ready to sign"
            className="h-11 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-3 pl-4 pr-11 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none transition-colors focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]"
          />
          <button
            type="button"
            disabled={disabled || loading}
            onClick={() => inputRef.current?.click()}
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:opacity-40"
            aria-label="Attach document"
            title="Attach PDF or Word document"
          >
            <Paperclip className="size-4" />
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => {
              handlePickFile(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!canSubmit || loading || disabled}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 active:scale-[0.98]"
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <>
              <span>{hasFile || createScenarioMode ? 'Create scenario' : 'Start practice'}</span>
              <ArrowRight className="size-4" aria-hidden />
            </>
          )}
        </button>
      </div>

      {file ? (
        <div className="flex items-center gap-2 rounded-lg bg-[color:var(--s3)]/80 px-3 py-2">
          <FileText className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sn-xs text-[color:var(--t1)]">{file.name}</span>
          <button
            type="button"
            onClick={() => setFile(null)}
            className="rounded-md p-1 text-[color:var(--t3)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
            aria-label="Remove attachment"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <p className="text-sn-xs text-[color:var(--t3)]">
          {createScenarioMode
            ? 'Attach a PDF or Word file to pull out each scenario before you assign it.'
            : 'Attach a PDF or Word file to pull out each scenario before practice.'}
        </p>
      )}

      {error ? (
        <p className="text-sn-xs text-[color:var(--r)]" role="alert">
          {error}
        </p>
      ) : null}

      <WorkspaceGuidelines />
    </div>
  );
}
