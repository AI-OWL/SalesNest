'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { stepsForTourKind } from './tourSteps';
import { useAppTourStore } from './useAppTourStore';
import type { AppTourStep } from './types';

type Rect = { top: number; left: number; width: number; height: number };

const PAD = 8;

function queryTarget(id: string | undefined): HTMLElement | null {
  if (!id || typeof document === 'undefined') return null;
  return document.querySelector(`[data-tour-id="${id}"]`);
}

function measureTarget(el: HTMLElement | null): Rect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 1 && r.height < 1) return null;
  return {
    top: r.top - PAD,
    left: r.left - PAD,
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}

function tooltipStyle(
  rect: Rect | null,
  placement: AppTourStep['placement'],
  cardW: number,
  cardH: number,
): CSSProperties {
  if (!rect || placement === 'center') {
    return {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      maxWidth: 'min(400px, calc(100vw - 32px))',
    };
  }

  const gap = 16;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let top = rect.top + rect.height / 2 - cardH / 2;
  let left = rect.left + rect.width + gap;

  if (placement === 'right' || (placement !== 'left' && placement !== 'bottom')) {
    left = rect.left + rect.width + gap;
    top = rect.top + rect.height / 2 - cardH / 2;
  }
  if (placement === 'left') {
    left = rect.left - cardW - gap;
    top = rect.top + rect.height / 2 - cardH / 2;
  }
  if (placement === 'bottom') {
    left = rect.left + rect.width / 2 - cardW / 2;
    top = rect.top + rect.height + gap;
  }

  left = Math.max(16, Math.min(left, vw - cardW - 16));
  top = Math.max(16, Math.min(top, vh - cardH - 16));

  return { top, left, maxWidth: cardW };
}

const BLUR_PANEL =
  'fixed z-[200] bg-[color:color-mix(in_oklab,var(--cosmos-base)_28%,transparent)] backdrop-blur-[16px] backdrop-saturate-[1.4]';

function TourScrim({ rect }: { rect: Rect | null }) {
  if (!rect) {
    return <div className={cn(BLUR_PANEL, 'inset-0')} aria-hidden />;
  }

  return (
    <>
      <div className={BLUR_PANEL} style={{ top: 0, left: 0, right: 0, height: rect.top }} aria-hidden />
      <div
        className={BLUR_PANEL}
        style={{ top: rect.top, left: 0, width: rect.left, height: rect.height }}
        aria-hidden
      />
      <div
        className={BLUR_PANEL}
        style={{ top: rect.top, left: rect.left + rect.width, right: 0, height: rect.height }}
        aria-hidden
      />
      <div
        className={BLUR_PANEL}
        style={{ top: rect.top + rect.height, left: 0, right: 0, bottom: 0 }}
        aria-hidden
      />

      <div
        className="pointer-events-none fixed z-[201] rounded-[12px] border border-[color:var(--blue)]/45 shadow-[0_0_0_1px_rgba(79,142,247,0.2),0_8px_28px_rgba(79,142,247,0.1)] transition-all duration-300 ease-out"
        style={{
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        }}
      />
    </>
  );
}

function AppTourCard({
  step,
  stepIndex,
  total,
  onBack,
  onNext,
  onSkip,
  style,
  centered,
}: {
  step: AppTourStep;
  stepIndex: number;
  total: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  style?: CSSProperties;
  centered?: boolean;
}) {
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === total - 1;
  const progress = ((stepIndex + 1) / total) * 100;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-tour-title"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        centered ? 'relative' : 'fixed z-[210]',
        'w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-[color:var(--line2)]',
        'bg-[color:var(--s1)] shadow-[0_20px_56px_-12px_rgba(0,0,0,0.55)]',
        'antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
      )}
      style={centered ? undefined : style}
    >
      <div
        className="h-0.5 bg-[color:var(--line)]"
        aria-hidden
      >
        <div
          className="h-full bg-[color:var(--blue)] transition-[width] duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Step {stepIndex + 1} of {total}
          </p>
          <button
            type="button"
            onClick={onSkip}
            className="rounded-lg p-1 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label="Skip tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="app-tour-title" className="text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {step.title}
        </h2>
        <p className="mt-2 text-[13px] leading-[1.55] text-[color:var(--t2)]">{step.body}</p>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-[color:var(--line)] pt-4">
          <button
            type="button"
            onClick={onSkip}
            className="text-[12px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[color:var(--line)] px-3 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </button>
            ) : null}
            <button
              type="button"
              onClick={onNext}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[color:var(--blue)] px-4 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              {isLast ? 'Done' : 'Next'}
              {!isLast ? <ChevronRight className="h-3.5 w-3.5" /> : null}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function AppTourOverlay() {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const active = useAppTourStore((s) => s.active);
  const kind = useAppTourStore((s) => s.kind);
  const stepIndex = useAppTourStore((s) => s.stepIndex);
  const nextStep = useAppTourStore((s) => s.nextStep);
  const prevStep = useAppTourStore((s) => s.prevStep);
  const skipTour = useAppTourStore((s) => s.skipTour);

  const steps = useMemo(() => (kind ? stepsForTourKind(kind) : []), [kind]);
  const step = steps[stepIndex];
  const [rect, setRect] = useState<Rect | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const refreshRect = useCallback(() => {
    if (!step?.target) {
      setRect(null);
      return;
    }
    setRect(measureTarget(queryTarget(step.target)));
  }, [step?.target]);

  useLayoutEffect(() => {
    if (!active || !step) return;
    if (step.route && pathname !== step.route && !pathname.startsWith(`${step.route}/`)) {
      router.push(step.route);
      return;
    }
    refreshRect();
  }, [active, step, pathname, router, refreshRect]);

  useEffect(() => {
    if (!active) return;
    const onResize = () => refreshRect();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    const t = window.setInterval(refreshRect, 400);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
      window.clearInterval(t);
    };
  }, [active, refreshRect]);

  useEffect(() => {
    if (!active || !step?.target) return;
    if (rect) return;
    const t = window.setTimeout(() => {
      refreshRect();
      const idx = stepIndex;
      if (!queryTarget(step.target) && idx < steps.length - 1) {
        nextStep();
      }
    }, 320);
    return () => window.clearTimeout(t);
  }, [active, step, rect, stepIndex, steps.length, refreshRect, nextStep]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skipTour();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, skipTour]);

  useEffect(() => {
    if (!active) {
      document.body.style.removeProperty('overflow');
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.removeProperty('overflow');
    };
  }, [active]);

  useEffect(() => {
    if (!active || !step?.target) return;
    const el = queryTarget(step.target);
    if (!el) return;
    el.setAttribute('data-tour-active', 'true');
    const prevZ = el.style.zIndex;
    const prevPos = el.style.position;
    if (!prevPos || prevPos === 'static') el.style.position = 'relative';
    el.style.zIndex = '205';
    return () => {
      el.removeAttribute('data-tour-active');
      el.style.zIndex = prevZ;
      el.style.position = prevPos;
    };
  }, [active, step?.target, rect]);

  if (!mounted || !active || !kind || !step) return null;

  const placement = step.placement ?? (step.target ? 'right' : 'center');
  const isCenter = placement === 'center' || !step.target;
  const cardStyle = isCenter ? undefined : tooltipStyle(rect, placement, 360, 200);

  return createPortal(
    <AnimatePresence mode="wait">
      <motion.div
        key={`tour-${step.id}`}
        className="fixed inset-0 z-[200]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        <TourScrim rect={isCenter ? null : rect} />

        {isCenter ? (
          <div className="pointer-events-none fixed inset-0 z-[210] flex items-center justify-center p-4">
            <div className="pointer-events-auto w-full max-w-[360px]">
              <AppTourCard
                step={step}
                stepIndex={stepIndex}
                total={steps.length}
                onBack={prevStep}
                onNext={nextStep}
                onSkip={skipTour}
                centered
              />
            </div>
          </div>
        ) : (
          <AppTourCard
            step={step}
            stepIndex={stepIndex}
            total={steps.length}
            onBack={prevStep}
            onNext={nextStep}
            onSkip={skipTour}
            style={cardStyle}
          />
        )}
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
