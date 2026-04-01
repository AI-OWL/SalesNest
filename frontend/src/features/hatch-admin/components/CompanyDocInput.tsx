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
    <div className="rounded-xl border border-border overflow-visible bg-muted/20">
      <div className="flex border-b border-border">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('upload')}
          className={cn(
            'flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px',
            mode === 'upload'
              ? 'border-primary text-foreground bg-background/80'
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
            'flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px',
            mode === 'paste'
              ? 'border-primary text-foreground bg-background/80'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          Paste text
        </button>
      </div>

      <div className="p-4 overflow-visible">
        {mode === 'upload' ? (
          <div className="space-y-2">
            {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
            <label
              className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 py-10 text-center cursor-pointer transition-colors hover:bg-muted/40',
                (uploading || disabled) && 'opacity-60 pointer-events-none',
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
              <span className="text-sm text-muted-foreground">
                Drop a PDF or DOCX here, or <span className="underline text-foreground">browse</span>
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
              className="flex min-h-[140px] w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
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
