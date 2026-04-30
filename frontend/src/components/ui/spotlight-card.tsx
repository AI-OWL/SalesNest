'use client';

import { cn } from '@/lib/utils';
import { useRef, useState, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';

export interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Radial highlight color when `interactive` is true. */
  spotlightColor?: string;
  /**
   * When false (default), renders a flat slab — no cursor-follow gradient (recommended for workspace).
   */
  interactive?: boolean;
}

/**
 * Optional mouse-follow spotlight. For SalesNest workspace surfaces, prefer `interactive={false}` for a clean, non-glassy slab.
 */
export function SpotlightCard({
  children,
  className,
  spotlightColor = 'rgba(255, 255, 255, 0.12)',
  interactive = false,
  ...props
}: SpotlightCardProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!interactive || !divRef.current) return;
    const rect = divRef.current.getBoundingClientRect();
    setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  if (!interactive) {
    return (
      <div
        ref={divRef}
        className={cn(
          'relative overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)]',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      className={cn(
        'relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-200 transition-colors hover:border-neutral-700',
        className,
      )}
      {...props}
    >
      <div
        className="pointer-events-none absolute -inset-px transition duration-300"
        style={{
          opacity,
          background: `radial-gradient(600px circle at ${position.x}px ${position.y}px, ${spotlightColor}, transparent 40%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
