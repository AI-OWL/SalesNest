'use client';

import { AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'default' | 'destructive';
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'default',
  onConfirm,
}: ConfirmModalProps) {
  const isDestructive = confirmVariant === 'destructive';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/60 backdrop-blur-sm"
        className={cn(
          'gap-0 overflow-hidden border border-[color:var(--line2)] bg-[color:var(--s2)] p-0',
          'shadow-[0_8px_30px_rgba(0,0,0,0.35)] sm:max-w-md',
        )}
      >
        <DialogHeader
          className={cn(
            'space-y-3 px-6 pt-6 text-left',
            isDestructive ? 'items-center text-center' : 'items-start',
          )}
        >
          {isDestructive ? (
            <span
              className="mx-auto flex size-10 items-center justify-center rounded-full bg-[color:var(--rt)]"
              aria-hidden
            >
              <AlertTriangle className="size-5 text-[color:var(--r)]" />
            </span>
          ) : null}
          <DialogTitle
            className={cn(
              'text-[15px] font-semibold leading-snug text-[color:var(--t1)]',
              isDestructive && 'text-center',
            )}
          >
            {title}
          </DialogTitle>
          {description ? (
            <DialogDescription
              className={cn(
                'text-[13px] leading-relaxed text-[color:var(--t2)]',
                isDestructive && 'text-center',
              )}
            >
              {description}
            </DialogDescription>
          ) : null}
        </DialogHeader>

        <DialogFooter
          className={cn(
            'mt-5 flex flex-col-reverse gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4',
            'sm:flex-row sm:justify-end sm:gap-2',
            '-mx-0 -mb-0 rounded-none',
          )}
        >
          <Button
            type="button"
            variant="outline"
            className="border-[color:var(--line2)] bg-transparent text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={isDestructive ? 'destructive' : 'default'}
            className={cn(
              isDestructive && 'bg-[color:var(--r)] text-white hover:bg-[color:var(--r)]/90',
            )}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
