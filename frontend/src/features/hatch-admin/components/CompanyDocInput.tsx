'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';
import { SetupSurfaceTextarea } from '@/features/hatch-setup/components';

interface CompanyDocInputProps {
  onExtractedText: (text: string) => void;
  disabled?: boolean;
}

export function CompanyDocInput({ onExtractedText, disabled }: CompanyDocInputProps) {
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!uploadSuccess) return;
    const t = window.setTimeout(() => setUploadSuccess(null), 8000);
    return () => window.clearTimeout(t);
  }, [uploadSuccess]);

  return (
    <div className="overflow-visible rounded-xl border border-input bg-background shadow-sm">
      <div className="flex rounded-t-[inherit] border-b border-border bg-muted/20">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setMode('upload');
            setUploadSuccess(null);
          }}
          className={cn(
            'flex-1 border-b-2 -mb-px py-2.5 text-[13px] font-semibold transition-colors',
            mode === 'upload'
              ? 'border-foreground/60 bg-background text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          Upload file
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setMode('paste');
            setUploadSuccess(null);
            setUploadError(null);
          }}
          className={cn(
            'flex-1 border-b-2 -mb-px py-2.5 text-[13px] font-semibold transition-colors',
            mode === 'paste'
              ? 'border-foreground/60 bg-background text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          Paste text
        </button>
      </div>

      <div className="overflow-visible bg-background p-4">
        {mode === 'upload' ? (
          <div className="space-y-2">
            {uploadSuccess ? (
              <div
                role="status"
                className="flex gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.08] px-3.5 py-2.5 text-sm text-emerald-950 shadow-sm dark:border-emerald-400/30 dark:bg-emerald-500/[0.12] dark:text-emerald-50"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
                <span className="leading-snug">{uploadSuccess}</span>
              </div>
            ) : null}
            {uploadError ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-3.5 py-2.5 text-sm text-[var(--sn-red)] shadow-sm"
              >
                {uploadError}
              </div>
            ) : null}
            <label
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-background px-6 py-10 text-center shadow-sm transition-colors hover:bg-muted/40',
                (uploading || disabled) && 'pointer-events-none opacity-60',
              )}
            >
              <input
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                disabled={uploading || disabled}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setUploading(true);
                  setUploadError(null);
                  setUploadSuccess(null);
                  const { data, error } = await uploadCompanyDocument(f);
                  setUploading(false);
                  e.target.value = '';
                  if (error) {
                    setUploadError(error);
                    setUploadSuccess(null);
                    return;
                  }
                  const extracted = (data?.extracted_text ?? '').trim();
                  if (extracted.length > 0) {
                    onExtractedText(data!.extracted_text);
                    setUploadSuccess(
                      `“${f.name}” uploaded successfully — extracted text was added to your fields.`,
                    );
                  } else {
                    setUploadError(
                      'Upload completed but no text could be extracted from this file. Try a different PDF/DOCX or use Paste text.',
                    );
                    setUploadSuccess(null);
                  }
                }}
              />
              {uploading ? (
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="h-7 w-7 text-muted-foreground" />
              )}
              <span className="text-[13px] font-normal leading-snug text-foreground">
                Drop a PDF or DOCX here, or <span className="underline underline-offset-2">browse</span>
              </span>
              <span className="text-[11px] text-muted-foreground">We&apos;ll extract text automatically</span>
            </label>
            <div className="document-upload-help rounded-lg border border-border/60 bg-muted/30 px-3 py-3 text-left">
              <p className="text-sm font-medium text-foreground/80">Accepted documents</p>
              <ul className="mt-2 space-y-1.5">
                {[
                  { icon: '📋', text: 'Sales playbooks and scripts' },
                  { icon: '🏢', text: 'Company overview / one-pagers' },
                  { icon: '💰', text: 'Pricing sheets and product catalogs' },
                  { icon: '❓', text: 'FAQ documents and objection guides' },
                  { icon: '📣', text: 'Marketing materials and brochures' },
                  { icon: '🎯', text: 'ICP definitions and buyer personas' },
                  { icon: '📊', text: 'Competitive battle cards' },
                ].map(({ icon, text }) => (
                  <li key={text} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span aria-hidden>{icon}</span>
                    {text}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground/80">
                Formats: PDF, DOCX — Max 25MB per file (server may enforce a lower cap).
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <SetupSurfaceTextarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              disabled={disabled}
              rows={6}
              placeholder="Paste your company's one-pager, pitch deck text, or product description…"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!pastedText.trim() || disabled}
              onClick={() => onExtractedText(pastedText.trim())}
            >
              Use pasted text
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
