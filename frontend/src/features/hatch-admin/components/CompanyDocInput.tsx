'use client';

import { useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';

interface CompanyDocInputProps {
  onExtractedText: (text: string) => void;
  disabled?: boolean;
}

export function CompanyDocInput({ onExtractedText, disabled }: CompanyDocInputProps) {
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  return (
    <div className="overflow-visible rounded-xl border border-border bg-muted/30 dark:border-white/[0.08] dark:bg-[var(--sn-bg-elevated)]">
      <div className="flex border-b border-border dark:border-white/[0.08]">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('upload')}
          className={cn(
            'flex-1 border-b-2 -mb-px py-2 text-[13px] font-semibold transition-colors',
            mode === 'upload'
              ? 'border-primary bg-background/60 text-foreground dark:bg-[var(--sn-bg-deep)]'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          Upload file
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('paste')}
          className={cn(
            'flex-1 border-b-2 -mb-px py-2 text-[13px] font-semibold transition-colors',
            mode === 'paste'
              ? 'border-primary bg-background/60 text-foreground dark:bg-[var(--sn-bg-deep)]'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          Paste text
        </button>
      </div>

      <div className="overflow-visible p-4">
        {mode === 'upload' ? (
          <div className="space-y-2">
            {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
            <label
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-6 py-10 text-center transition-colors hover:bg-muted/40 dark:bg-[var(--sn-bg-deep)] dark:border-white/15 dark:hover:bg-white/[0.03]',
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
                  const { data, error } = await uploadCompanyDocument(f);
                  setUploading(false);
                  e.target.value = '';
                  if (error) {
                    setUploadError(error);
                    return;
                  }
                  if (data?.extracted_text) onExtractedText(data.extracted_text);
                }}
              />
              {uploading ? (
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="h-7 w-7 text-muted-foreground" />
              )}
              <span
                className="text-[13px] font-normal leading-snug"
                style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
              >
                Drop a PDF or DOCX here, or <span className="text-foreground underline">browse</span>
              </span>
              <span className="text-[11px] text-muted-foreground/90">
                We&apos;ll extract text automatically
              </span>
            </label>
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              disabled={disabled}
              rows={6}
              placeholder="Paste your company's one-pager, pitch deck text, or product description…"
              className="flex min-h-[140px] w-full resize-y rounded-[10px] border border-border bg-background px-3.5 py-2.5 text-sm leading-normal placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10 dark:bg-[var(--sn-bg-deep)]"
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
