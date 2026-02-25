'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { BookOpen, Zap, Phone } from 'lucide-react';

/** Design system: glassmorphism modal — bg-white/40, backdrop-blur-md, border-white/60 */
export interface BuildingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buildingName: string;
  /** Optional: module/building ID for progress (e.g. for onCallSuccess) */
  moduleId?: string | null;
  /** Called when user completes the AI Call block with success (unlocks next module). */
  onCallSuccess?: () => void;
  /** Optional: block IDs or content to show for Read, Quiz, AI Call */
  blocks?: { read?: string; quiz?: string; aiCall?: string };
}

const BLOCKS = [
  { key: 'read', label: 'Read', icon: BookOpen, description: 'Learn key concepts and frameworks.' },
  { key: 'quiz', label: 'Quiz', icon: Zap, description: 'Check your understanding.' },
  { key: 'aiCall', label: 'AI Call', icon: Phone, description: 'Practice with an AI-powered call.' },
] as const;

export function BuildingModal({
  open,
  onOpenChange,
  buildingName,
  moduleId,
  onCallSuccess,
  blocks = {},
}: BuildingModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-lg border border-white/60 bg-white/40 backdrop-blur-md shadow-[0_25px_50px_-12px_rgba(124,58,237,0.25)] rounded-2xl p-6 gap-6"
        style={{ color: '#2E1065' }}
      >
        <DialogHeader>
          <DialogTitle className="text-xl font-bold" style={{ color: '#2E1065' }}>
            {buildingName}
          </DialogTitle>
          <DialogDescription className="opacity-80" style={{ color: '#2E1065' }}>
            Complete the blocks below to progress.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {BLOCKS.map(({ key, label, icon: Icon, description }) => (
            <div
              key={key}
              className="rounded-xl border border-white/60 bg-white/30 backdrop-blur-sm p-4 flex items-start gap-3"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#A78BFA]/20">
                <Icon className="h-5 w-5 text-[#7C3AED]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold" style={{ color: '#2E1065' }}>{label}</p>
                <p className="text-sm opacity-80 mt-0.5" style={{ color: '#2E1065' }}>
                  {description}
                </p>
                {blocks[key as keyof typeof blocks] && (
                  <p className="text-xs mt-2 opacity-70" style={{ color: '#2E1065' }}>
                    {blocks[key as keyof typeof blocks]}
                  </p>
                )}
                {key === 'aiCall' && onCallSuccess && (
                  <button
                    type="button"
                    onClick={() => {
                      onCallSuccess();
                      onOpenChange(false);
                    }}
                    className="mt-3 px-3 py-1.5 rounded-lg text-sm font-medium bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-colors"
                  >
                    Complete with Success
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
