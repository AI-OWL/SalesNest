'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type Props = {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  modalTitle: string;
  modalDescription?: string;
  previewLines?: number;
  variant?: 'default' | 'quiz';
  attachControl?: ReactNode;
  onFocus?: () => void;
  /** Shows a subtle “from your sources” label when pre-filled */
  prefilled?: boolean;
};

const modalTextareaCls =
  'w-full min-h-[min(50vh,360px)] resize-y rounded-xl bg-[color:var(--s3)] px-4 py-3.5 text-[15px] leading-[1.65] text-[color:var(--t1)] shadow-none outline-none ring-1 ring-[color:var(--line2)] placeholder:text-[color:var(--t3)] transition-shadow focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_45%,transparent)]';

export function OnboardingExpandableTextField({
  id: idProp,
  value,
  onChange,
  placeholder = 'Click to add details…',
  disabled,
  className,
  modalTitle,
  modalDescription,
  previewLines = 3,
  attachControl,
  onFocus,
  prefilled = false,
}: Props) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const modalTextareaRef = useRef<HTMLTextAreaElement>(null);

  const hasContent = Boolean(value.trim());
  const previewClamp =
    previewLines === 2 ? 'line-clamp-2' : previewLines === 4 ? 'line-clamp-4' : 'line-clamp-3';

  useEffect(() => {
    if (open) {
      setDraft(value);
      const t = window.setTimeout(() => {
        const el = modalTextareaRef.current;
        el?.focus();
        el?.setSelectionRange(el.value.length, el.value.length);
      }, 50);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open, value]);

  const save = () => {
    onChange(draft);
    setOpen(false);
  };

  const openEditor = () => {
    if (disabled) return;
    onFocus?.();
    setOpen(true);
  };

  return (
    <>
      <div className={cn('relative', className)}>
        <button
          type="button"
          id={id}
          disabled={disabled}
          onClick={openEditor}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'group w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/50 px-4 py-3.5 text-left transition-[border-color,background-color] duration-150',
            hasContent && prefilled && 'border-[color:color-mix(in_oklab,var(--onb-blue)_18%,var(--line2)_82%)]',
            'hover:border-[color:color-mix(in_oklab,var(--onb-blue)_28%,var(--line2)_72%)] hover:bg-[color:var(--s2)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]',
            disabled && 'cursor-not-allowed opacity-55',
            attachControl && 'pr-12',
          )}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[color:var(--t3)]">
              {hasContent ? (prefilled ? 'Pre-filled answer' : 'Your answer') : 'Tap to add'}
            </span>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--onb-blue)] opacity-90 transition-opacity group-hover:opacity-100">
              <Pencil className="h-3 w-3" aria-hidden />
              {hasContent ? 'Edit' : 'Add'}
            </span>
          </div>
          <span
            className={cn(
              'block whitespace-pre-wrap text-[14px] leading-relaxed',
              hasContent ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
              previewClamp,
            )}
          >
            {hasContent ? value : placeholder}
          </span>
        </button>
        {attachControl ? <div className="absolute right-3 top-3 z-[1]">{attachControl}</div> : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton
          className="flex max-h-[min(90vh,780px)] w-full max-w-[min(840px,calc(100%-1.5rem))] flex-col gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[0_24px_80px_rgba(0,0,0,0.45)] ring-0 sm:max-w-[840px]"
          overlayClassName="bg-black/60 supports-backdrop-filter:backdrop-blur-[6px]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader className="shrink-0 space-y-1 border-b border-[color:var(--line)] px-6 py-5 text-left">
            <DialogTitle className="text-[1.125rem] font-semibold tracking-tight text-[color:var(--t1)]">
              {modalTitle}
            </DialogTitle>
            {modalDescription ? (
              <DialogDescription className="max-w-[60ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                {modalDescription}
              </DialogDescription>
            ) : null}
          </DialogHeader>

          <div className="relative min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <textarea
              ref={modalTextareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              disabled={disabled}
              rows={14}
              className={cn(modalTextareaCls, attachControl && 'pr-12')}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  save();
                }
              }}
            />
            {attachControl ? <div className="absolute right-8 top-7">{attachControl}</div> : null}
          </div>

          <DialogFooter className="shrink-0 items-center gap-3 border-t border-[color:var(--line)] px-6 py-4 sm:justify-between">
            <p className="hidden text-[12px] text-[color:var(--t3)] sm:block">
              {draft.trim().length > 0 ? `${draft.trim().length} characters` : 'You can refine this anytime later'}
            </p>
            <div className="flex w-full gap-2 sm:w-auto sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                className="h-10 flex-1 px-4 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] sm:flex-none"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="h-10 flex-1 border-0 bg-[color:var(--onb-blue)] px-5 text-[14px] font-semibold text-white shadow-none hover:brightness-110 sm:min-w-[7.5rem] sm:flex-none"
                onClick={save}
              >
                Save
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
