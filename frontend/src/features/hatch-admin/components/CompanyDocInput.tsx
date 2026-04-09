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
    <div className="overflow-visible rounded-xl border border-border bg-muted/30 dark:border-white/[0.08] dark:bg-[#1a2339]">
      {/* Tab strip: Hatch training-canvas base (#161c2d); active tab lifts to card layer (#1a2339) + primary rule */}
      <div className="flex rounded-t-[inherit] border-b border-border dark:border-white/[0.08] dark:bg-[#161c2d]">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('upload')}
          className={cn(
            'flex-1 border-b-2 -mb-px py-2.5 text-[13px] font-semibold transition-colors',
            mode === 'upload'
              ? 'border-primary bg-background/70 text-foreground dark:bg-[#1a2339] dark:text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground dark:hover:text-foreground/90',
          )}
        >
          Upload file
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('paste')}
          className={cn(
            'flex-1 border-b-2 -mb-px py-2.5 text-[13px] font-semibold transition-colors',
            mode === 'paste'
              ? 'border-primary bg-background/70 text-foreground dark:bg-[#1a2339] dark:text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground dark:hover:text-foreground/90',
          )}
        >
          Paste text
        </button>
      </div>

      <div className="overflow-visible bg-muted/20 p-4 dark:bg-[#1a2339]">
        {mode === 'upload' ? (
          <div className="space-y-2">
            {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
            <label
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center transition-colors hover:bg-muted/45',
                'dark:border-white/12 dark:bg-[#0f1419] dark:hover:bg-[#121a28]',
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
                <Upload className="h-7 w-7 text-foreground/80 dark:text-foreground/90" />
              )}
              <span className="text-[13px] font-normal leading-snug text-foreground/90 dark:text-foreground/95">
                Drop a PDF or DOCX here, or <span className="text-foreground underline underline-offset-2">browse</span>
              </span>
              <span className="text-[11px] text-muted-foreground dark:text-muted-foreground/85">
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
              className="flex min-h-[140px] w-full resize-y rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm leading-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/12 dark:bg-[#0f1419]"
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
