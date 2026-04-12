'use client';

import { useCallback, useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import type { Module } from '@/store/hatchCourseStore';
import { cn } from '@/lib/utils';

/** Keep in sync with `frontend/package.json` pdfjs-dist version (worker must match). */
const PDFJS_DIST_VERSION = '4.10.38';

async function extractTextFromPdfFile(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${PDFJS_DIST_VERSION}/build/pdf.worker.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .join(' ');
    parts.push(line);
  }
  return parts.join('\n\n').trim();
}

export interface QuickModuleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  onSuccess: (module: Module) => void;
}

export function QuickModuleModal({ open, onOpenChange, courseId, onSuccess }: QuickModuleModalProps) {
  const createModuleFromDocument = useHatchCourseStore((s) => s.createModuleFromDocument);
  const clearError = useHatchCourseStore((s) => s.clearError);

  const [topic, setTopic] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [blockCount, setBlockCount] = useState<5 | 6 | 7>(6);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const documentText = pastedText.trim();
  const canSubmit = documentText.length >= 50 && !busy;

  const resetForm = useCallback(() => {
    setTopic('');
    setPastedText('');
    setBlockCount(6);
    setPdfName(null);
    setLocalError(null);
  }, []);

  useEffect(() => {
    if (open) {
      clearError();
      setLocalError(null);
    }
  }, [open, clearError]);

  const handlePdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setLocalError('Please choose a PDF file.');
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      const text = await extractTextFromPdfFile(file);
      if (text.length < 50) {
        setLocalError('Could not extract enough text from this PDF. Try pasting the content instead.');
        setPdfName(null);
        return;
      }
      setPastedText(text);
      setPdfName(file.name);
    } catch {
      setLocalError('Failed to read the PDF. Try pasting the text instead.');
      setPdfName(null);
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (documentText.length < 50) {
      setLocalError('Add at least 50 characters of source material (paste or PDF).');
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      const mod = await createModuleFromDocument(courseId, {
        document_text: documentText,
        title_hint: topic.trim() || undefined,
        block_count: blockCount,
      });
      if (mod) {
        resetForm();
        onOpenChange(false);
        onSuccess(mod);
      } else {
        setLocalError(useHatchCourseStore.getState().error || 'Generation failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy && !next) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className={cn('max-w-lg max-h-[90vh] overflow-y-auto sm:max-w-xl')}
        onPointerDownOutside={(e) => {
          if (busy) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Quick module from document</DialogTitle>
          <DialogDescription>
            Paste a spec sheet, pricing update, competitor note, or upload a PDF. We only send extracted text to the
            server — not the file. The new module stays draft until you mark it ready.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="quick-module-topic">Topic / title hint (optional)</Label>
            <Input
              id="quick-module-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Q2 pricing & packaging"
              disabled={busy}
            />
          </div>

          <div className="grid gap-2">
            <Label>Depth (number of screens)</Label>
            <div className="flex flex-wrap gap-2">
              {([5, 6, 7] as const).map((n) => (
                <Button
                  key={n}
                  type="button"
                  size="sm"
                  variant={blockCount === n ? 'default' : 'outline'}
                  onClick={() => setBlockCount(n)}
                  disabled={busy}
                >
                  {n} screens
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="quick-module-pdf">PDF (optional)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="quick-module-pdf"
                type="file"
                accept="application/pdf"
                className="cursor-pointer text-sm"
                disabled={busy}
                onChange={handlePdfChange}
              />
              {pdfName ? (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <FileText className="h-3.5 w-3.5" />
                  {pdfName}
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="quick-module-text">Source text</Label>
            <textarea
              id="quick-module-text"
              className="min-h-[180px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste the document here, or extract from a PDF above…"
              disabled={busy}
            />
            <p className="text-xs text-muted-foreground">{documentText.length} characters (min 50)</p>
          </div>

          {localError ? (
            <p className="text-sm text-destructive" role="alert">
              {localError}
            </p>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={handleGenerate} disabled={!canSubmit}>
            {busy ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating…
              </>
            ) : (
              'Generate module'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
