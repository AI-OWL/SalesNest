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

interface HatchNudgeModalProps {
  open: boolean;
  onClose: () => void;
  onSwitchToTeam: () => void;
}

export function HatchNudgeModal({
  open,
  onClose,
  onSwitchToTeam,
}: HatchNudgeModalProps) {
  return (
    <Dialog open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manage a team?</DialogTitle>
          <DialogDescription>
            Since you&apos;re a manager, the Team path gives you access to Hatch
            — our Hatch-powered coaching and comparison tools — plus team
            dashboards, invitations, and more.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Stay Individual
          </Button>
          <Button onClick={onSwitchToTeam}>Switch to Team</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
