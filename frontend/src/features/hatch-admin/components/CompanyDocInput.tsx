'use client';

import { useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';
import { SetupSurfaceTextarea } from '@/features/hatch-setup/components';

interface CompanyDocInputProps {
  onExtractedText: (text: string) => void;
  disabled?: boolean;
  /** Tighter layout; hides the long “Accepted documents” list (e.g. Company Information add-ons). */
  variant?: 'default' | 'compact';
  /**
   * When used inside a stretched grid cell next to a sibling, fills height and tapers padding
   * so the pair matches (Company Information optional add-ons).
   */
  layout?: 'default' | 'cell';
}

export function CompanyDocInput({ onExtractedText, disabled, variant = 'default', layout = 'default' }: CompanyDocInputProps) {
  const compact = variant === 'compact';
  const cell = layout === 'cell' && compact;
  const textareaRows = cell ? 3 : compact ? 4 : 6;
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  return (
    <div
      className={cn(
        'overflow-visible rounded-xl border border-input bg-background shadow-sm',
        compact && 'shadow-none',
        cell && 'flex h-full min-h-0 flex-col',
      )}
    >
      <div
        className={cn(
          'flex shrink-0 rounded-t-[inherit] border-b border-border bg-muted/20',
          compact && 'min-h-0',
        )}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('upload')}
          className={cn(
            'flex-1 border-b-2 -mb-px font-semibold transition-colors',
            cell ? 'py-1.5 text-sn-xs' : compact ? 'py-2 text-sn-xs' : 'py-2.5 text-sn-sm',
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
          onClick={() => setMode('paste')}
          className={cn(
            'flex-1 border-b-2 -mb-px font-semibold transition-colors',
            cell ? 'py-1.5 text-sn-xs' : compact ? 'py-2 text-sn-xs' : 'py-2.5 text-sn-sm',
            mode === 'paste'
              ? 'border-foreground/60 bg-background text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          Paste text
        </button>
      </div>

      <div
        className={cn(
          'overflow-visible bg-background',
          cell && 'min-h-0 flex-1 p-2.5',
          !cell && (compact ? 'p-2.5 sm:p-3' : 'p-4'),
        )}
      >
        {mode === 'upload' ? (
          <div
            className={cn('space-y-2', compact && 'space-y-1.5', cell && 'flex h-full min-h-0 flex-col')}>
            {uploadError && <p className="shrink-0 text-sm text-destructive">{uploadError}</p>}
            <label
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-input bg-background text-center shadow-sm transition-colors hover:bg-muted/40',
                cell && 'min-h-0 flex-1 px-2.5 py-3 sm:py-4',
                !cell && (compact ? 'px-3 py-5' : 'gap-2 rounded-xl px-6 py-10'),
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
                <Loader2
                  className={cn('animate-spin text-muted-foreground', compact ? 'h-5 w-5' : 'h-7 w-7')}
                />
              ) : (
                <Upload className={cn('text-muted-foreground', compact ? 'h-5 w-5' : 'h-7 w-7')} />
              )}
              <span className={cn('font-normal leading-snug text-foreground', compact ? 'text-sn-xs' : 'text-sn-sm')}>
                Drop a PDF or DOCX here, or <span className="underline underline-offset-2">browse</span>
              </span>
              <span className={cn('text-muted-foreground', compact ? 'text-sn-xs' : 'text-sn-xs')}>
                We&apos;ll extract text automatically
              </span>
            </label>
            {compact ? (
              <p
                className={cn(
                  'text-center text-sn-xs text-muted-foreground/90',
                  cell && 'shrink-0',
                )}
              >
                PDF or DOCX · up to 25MB
              </p>
            ) : (
              <div className="document-upload-help rounded-lg border border-border/60 bg-muted/30 px-3 py-3 text-left">
                <p className="text-sm font-medium text-foreground/80">Accepted documents</p>
                <ul className="mt-2 space-y-1.5">
                  {[
                    { icon: '📋', text: 'Sales playbooks and scripts' },
                    { icon: '🏢', text: 'Company overview / one pagers' },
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
            )}
          </div>
        ) : (
          <div
            className={cn('space-y-2', cell && 'flex h-full min-h-0 flex-col')}>
            <SetupSurfaceTextarea
              className={cell ? 'min-h-0 flex-1' : undefined}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              disabled={disabled}
              rows={textareaRows}
              placeholder="Paste your company's one pager, pitch deck text, or product description…"
            />
            <Button
              className={cell ? 'shrink-0' : undefined}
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
