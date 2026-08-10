'use client';

import { cn } from '@/lib/utils';
import styles from './sandboxLayout.module.css';

/** Three-dot typing indicator for tutor chat. */
export function SandboxTypingDots({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5',
        className,
      )}
      aria-label="Tutor is typing"
      aria-live="polite"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={styles.typingDot}
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </div>
  );
}
