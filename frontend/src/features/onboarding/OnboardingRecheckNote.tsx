'use client';

import { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const SEEN_KEY = 'salesnest_onboarding_recheck_seen';

/**
 * One-time popup reminding the client to verify AI pre-filled answers.
 * Shows on the first onboarding visit, then never again (persisted in localStorage).
 */
export function OnboardingRecheckDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN_KEY)) setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore unavailable storage */
    }
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) dismiss(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="size-4 shrink-0 text-[color:var(--onb-blue,#4f8cff)]" aria-hidden />
            Review pre-filled answers
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            We generated these answers from your website and documents. Read through each one and
            edit anything that looks wrong before you continue.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={dismiss} className="min-w-[120px]">
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
