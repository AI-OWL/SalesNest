'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Flame } from 'lucide-react';

const STREAK_WARNING_HOURS = 2; // Show popup when streak ends within 2 hours
const STREAK_DISMISS_KEY = 'sn_streak_ending_dismissed_at';

interface StreakEndingModalProps {
  streakEndsAt: string | null; // ISO datetime
  streakCurrent: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StreakEndingModal({ streakEndsAt, streakCurrent, open, onOpenChange }: StreakEndingModalProps) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!streakEndsAt || streakCurrent <= 0) {
      setVisible(false);
      return;
    }
    const endsAt = new Date(streakEndsAt);
    const now = new Date();
    const msLeft = endsAt.getTime() - now.getTime();
    const hoursLeft = msLeft / (1000 * 60 * 60);
    const dismissed = sessionStorage.getItem(STREAK_DISMISS_KEY);
    const dismissedAt = dismissed ? parseInt(dismissed, 10) : 0;
    // Show if streak ends within 2 hours and not dismissed in the last 30 minutes
    if (hoursLeft > 0 && hoursLeft <= STREAK_WARNING_HOURS && (Date.now() - dismissedAt) > 30 * 60 * 1000) {
      setVisible(true);
      onOpenChange(true);
    } else {
      setVisible(false);
    }
  }, [streakEndsAt, streakCurrent, onOpenChange]);

  const handleDismiss = () => {
    sessionStorage.setItem(STREAK_DISMISS_KEY, String(Date.now()));
    setVisible(false);
    onOpenChange(false);
  };

  const handleTrainNow = () => {
    sessionStorage.setItem(STREAK_DISMISS_KEY, String(Date.now()));
    setVisible(false);
    onOpenChange(false);
    router.push('/training');
  };

  const formatTimeLeft = () => {
    if (!streakEndsAt) return '';
    const endsAt = new Date(streakEndsAt);
    const now = new Date();
    const mins = Math.max(0, Math.round((endsAt.getTime() - now.getTime()) / 60000));
    if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    return `${mins} min`;
  };

  return (
    <Dialog open={open && visible} onOpenChange={(o) => { if (!o) handleDismiss(); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Flame className="h-6 w-6 shrink-0 text-amber-500 fill-amber-500" />
            <DialogTitle>Your streak is ending soon!</DialogTitle>
          </div>
          <DialogDescription>
            You have a {streakCurrent}-day streak. Complete a practice call in the next {formatTimeLeft()} to keep it.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-3 mt-4">
          <Button onClick={handleTrainNow} className="flex-1">
            Train now
          </Button>
          <Button variant="outline" onClick={handleDismiss}>
            Remind later
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
