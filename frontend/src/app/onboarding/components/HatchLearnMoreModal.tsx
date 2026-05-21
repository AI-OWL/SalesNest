'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { GraduationCap, Sparkles, Users, BarChart3, Target, BookOpen } from 'lucide-react';

interface HatchLearnMoreModalProps {
  open: boolean;
  onClose: () => void;
}

export function HatchLearnMoreModal({ open, onClose }: HatchLearnMoreModalProps) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <GraduationCap className="h-5 w-5" />
            </div>
            <DialogTitle className="text-xl">What is Hatch?</DialogTitle>
          </div>
          <DialogDescription className="text-base">
            Hatch is SalesNest's intelligent onboarding and coaching program designed to
            get your new sales reps productive faster.
          </DialogDescription>
        </DialogHeader>

        {/* Video Placeholder */}
        <div className="aspect-video bg-muted rounded-lg flex items-center justify-center border border-dashed border-border">
          <div className="text-center text-muted-foreground">
            <GraduationCap className="h-12 w-12 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Video coming soon</p>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Hatch Coaching</p>
              <p className="text-xs text-muted-foreground">
                Personalized feedback and practice scenarios
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Structured Curriculum</p>
              <p className="text-xs text-muted-foreground">
                Custom courses for your product and process
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Team Onboarding</p>
              <p className="text-xs text-muted-foreground">
                Manage and track multiple reps at once
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Progress Tracking</p>
              <p className="text-xs text-muted-foreground">
                See who's ready and who needs help
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Target className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Skill Assessment</p>
              <p className="text-xs text-muted-foreground">
                Placement tests to identify gaps
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end mt-4">
          <Button onClick={onClose}>
            Got it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
