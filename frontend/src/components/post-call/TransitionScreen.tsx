'use client';

import { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface TransitionScreenProps {
  personaName: string;
  durationSeconds: number;
  onComplete: () => void;
}

export function TransitionScreen({
  personaName,
  durationSeconds,
  onComplete,
}: TransitionScreenProps) {
  useEffect(() => {
    const timer = setTimeout(onComplete, 1500);
    return () => clearTimeout(timer);
  }, [onComplete]);

  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  const durationLabel = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;

  return (
    <div className="post-call-transition">
      <div className="transition-content">
        <div className="transition-icon transition-icon--success">
          <CheckCircle2 className="h-12 w-12 text-primary" strokeWidth={1.75} aria-hidden />
        </div>
        <h2 className="transition-title">Session complete</h2>
        <p className="transition-meta">
          {durationLabel} with {personaName}
        </p>
        <p className="transition-sub">How did that feel?</p>
        <div className="transition-progress">
          <div className="transition-progress__bar transition-progress__bar--animate" />
        </div>
      </div>
    </div>
  );
}
