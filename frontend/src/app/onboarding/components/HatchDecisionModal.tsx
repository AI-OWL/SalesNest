'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface HatchDecisionModalProps {
  open: boolean;
  onEnable: () => void;
  onSkip: () => void;
}

export function HatchDecisionModal({
  open,
  onEnable,
  onSkip,
}: HatchDecisionModalProps) {
  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enable Hatch?</DialogTitle>
          <DialogDescription>
            Hatch provides AI-powered coaching, deal intelligence, and team
            performance analytics. You can always enable it later from settings.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onSkip}>
            Skip for Now
          </Button>
          <Button onClick={onEnable}>Enable Hatch</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
