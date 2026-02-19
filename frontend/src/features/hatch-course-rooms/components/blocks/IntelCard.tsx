'use client';

import { motion } from 'framer-motion';
import { User } from 'lucide-react';
import type { IntelBlock } from '../../types';
import { cn } from '@/lib/utils';

interface IntelCardProps {
  block: IntelBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function IntelCard({ block, isCompleted, onMarkComplete, darkMode = false }: IntelCardProps) {
  const { prospectDossier, painSignals, context } = block.content;

  const hasDossier =
    prospectDossier &&
    (prospectDossier.name || prospectDossier.role || prospectDossier.company || prospectDossier.context);
  const hasPain = painSignals && painSignals.length > 0;
  const hasContext = (prospectDossier?.context ?? context)?.trim();

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border w-full min-w-0 max-w-full',
        'bg-[#0f1322]',
        'border-[#e8392d]/30',
        'shadow-[0_0_0_1px_rgba(232,57,45,0.06),0_32px_80px_rgba(0,0,0,0.6)]',
      )}
    >
      <div className="absolute top-0 left-16 right-16 h-px bg-gradient-to-r from-transparent via-[#e8392d]/50 to-transparent pointer-events-none" />
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[500px] h-64 bg-[radial-gradient(ellipse,rgba(232,57,45,0.06)_0%,transparent_70%)] pointer-events-none" />
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />
      <div className="relative z-10 space-y-8 py-8 sm:py-10 px-6 sm:px-10">
      {/* Pill + Title — ref image 3 (Prospect Dossier) */}
      <div className="min-w-0">
        <span className="inline-flex items-center rounded-full bg-primary/20 border border-primary/30 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-primary mb-4 inline-block">
          Intel card
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {block.title}
        </h2>
      </div>

      {/* Main card — ref image 3: profile + color-coded sections */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="min-w-0 max-w-full overflow-hidden bg-transparent border-0 shadow-none"
      >
        {/* Profile row */}
        {hasDossier && (
          <div className="p-6 sm:p-8 flex items-start gap-4 border-b border-border">
            <div className="shrink-0 w-14 h-14 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center">
              <User className="w-7 h-7 text-primary" />
            </div>
            <div className="min-w-0">
              {(prospectDossier!.name || prospectDossier!.role || prospectDossier!.company) && (
                <>
                  {prospectDossier!.name && (
                    <p className="text-lg font-bold text-foreground">{prospectDossier!.name}</p>
                  )}
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {[prospectDossier!.role, prospectDossier!.company].filter(Boolean).join(' • ') || null}
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        <div className="divide-y divide-border">
          {/* Pain point / Context — green label ref image 3 */}
          {hasContext && (
            <div className="px-6 sm:px-8 py-5">
              <p className="text-xs font-bold uppercase tracking-wider mb-2 text-success">
                Pain point / context
              </p>
              <p className="text-[15px] leading-relaxed text-foreground break-words">
                {prospectDossier!.context ?? context}
              </p>
            </div>
          )}

          {/* Red flags to listen for — red label ref image 3 */}
          {hasPain && (
            <div className="px-6 sm:px-8 py-5">
              <p className="text-xs font-bold uppercase tracking-wider mb-3 text-destructive">
                Red flags to listen for
              </p>
              <p className="text-[15px] leading-relaxed text-foreground break-words">
                {painSignals!.map((s, i) => (
                  <span key={i}>
                    {i > 0 && ' • '}
                    {s}
                  </span>
                ))}
              </p>
            </div>
          )}

          {/* Opening strategy — green label (optional; we use context above, can add a generic line) */}
          {hasDossier && (
            <div className="px-6 sm:px-8 py-5">
              <p className="text-xs font-bold uppercase tracking-wider mb-2 text-success">
                Opening strategy
              </p>
              <p className="text-[15px] leading-relaxed text-foreground break-words">
                Reference their role and company. Ask about their biggest challenge right now and what they’ve already tried.
              </p>
            </div>
          )}
        </div>
      </motion.div>

      {!isCompleted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full max-w-md py-3.5 px-6 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          Continue to practice
        </button>
      )}
      </div>
    </div>
  );
}
