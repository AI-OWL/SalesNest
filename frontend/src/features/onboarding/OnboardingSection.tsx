'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

type Props = {
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
};

/**
 * Section card with subtle emphasis when the block sits in the viewport “focus” band (middle third).
 * Motion respects prefers-reduced-motion.
 */
export function OnboardingSection({
  id,
  eyebrow,
  title,
  description,
  children,
  className,
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const ratio = entry.intersectionRatio;
        const visible = entry.isIntersecting && ratio >= 0.12;
        setIsFocused(visible);
      },
      {
        root: null,
        rootMargin: '-36% 0px -36% 0px',
        threshold: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.35, 0.5, 0.65, 0.8, 1],
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={ref}
      id={`section-${id}`}
      className={cn(
        'scroll-mt-36 rounded-2xl border border-slate-200/80 bg-white/85 p-6 shadow-[0_18px_46px_rgba(37,56,88,0.08)] backdrop-blur-sm md:p-8',
        'ring-1 ring-[color:color-mix(in_oklab,var(--onb-blue,#3b82f6)_10%,transparent)] dark:border-border/80 dark:bg-card/40 dark:shadow-sm dark:ring-white/[0.06]',
        !reducedMotion &&
          'transition-[transform,box-shadow,border-color,background-color] duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)]',
        reducedMotion && 'transition-[border-color,box-shadow,background-color] duration-200',
        isFocused
          ? 'border-[color:color-mix(in_oklab,var(--onb-blue,#3b82f6)_34%,white)] bg-white ring-2 ring-[color:color-mix(in_oklab,var(--onb-blue,#3b82f6)_22%,transparent)] shadow-[0_22px_54px_rgba(59,130,246,0.12)] dark:border-primary/35 dark:bg-card/50 dark:ring-primary/25 dark:shadow-lg'
          : 'dark:border-border/80',
        !reducedMotion && isFocused && '-translate-y-px md:-translate-y-0.5',
        className
      )}
    >
      <header className="mb-6 space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-black dark:text-foreground">
          {eyebrow}
        </p>
        <h2 className="text-xl font-semibold tracking-tight text-black dark:text-foreground md:text-2xl">{title}</h2>
        {description ? (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </header>
      {children}
    </section>
  );
}
