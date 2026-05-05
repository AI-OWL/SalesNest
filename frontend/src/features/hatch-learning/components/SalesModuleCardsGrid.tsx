'use client';

import { type ComponentType, type CSSProperties } from 'react';
import {
  Building2,
  TrendingUp,
  Target,
  Mic2,
  MessageSquare,
  Puzzle,
  FileCheck,
  Users,
  Mail,
  Trophy,
  Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModuleSummary } from '@/features/hatch-learning/api';

type ExtendedStatus = 'completed' | 'active' | 'locked';

type ModuleScene = {
  name: string;
  role: string;
  desc: string;
  Icon: ComponentType<{ className?: string; style?: CSSProperties }>;
};

export const MODULE_CARD_SCENES: ModuleScene[] = [
  { name: 'Company Context', role: 'Understand our company, mission, products and market.', desc: '', Icon: Building2 },
  { name: 'Your Impact', role: 'Understand your role, goals and how you create impact.', desc: '', Icon: TrendingUp },
  { name: 'Ideal Customer Profile (ICP)', role: 'Learn who we serve best and how we solve their problems.', desc: '', Icon: Target },
  { name: 'Your Pitch', role: 'Craft a compelling pitch that connects and drives interest.', desc: '', Icon: Mic2 },
  { name: 'Discovery Questions', role: 'Ask the right questions to uncover real needs and priorities.', desc: '', Icon: MessageSquare },
  { name: 'Solution Mapping (Pain Killers)', role: 'Position our solutions as the answer to their problems.', desc: '', Icon: Puzzle },
  { name: 'Closing Strategy', role: 'Learn proven techniques to close with confidence.', desc: '', Icon: FileCheck },
  { name: 'Building Rapport', role: 'Build trust and strong relationships that open doors.', desc: '', Icon: Users },
  { name: 'Follow Up', role: 'Stay top of mind and move conversations forward.', desc: '', Icon: Mail },
  { name: 'Conversation Arena', role: 'Put everything together in a realistic AI-powered sales conversation.', desc: '', Icon: Trophy },
];

function moduleHeroStyle(status: ExtendedStatus): CSSProperties {
  if (status === 'active') {
    return {
      background:
        'linear-gradient(148deg, color-mix(in oklab, var(--blue-p) 38%, var(--s3)) 0%, color-mix(in oklab, var(--blue) 62%, var(--s2)) 44%, color-mix(in oklab, var(--blue-h) 48%, var(--s3)) 100%)',
    };
  }
  if (status === 'completed') {
    return {
      background:
        'linear-gradient(148deg, color-mix(in oklab, var(--g) 34%, var(--s3)) 0%, color-mix(in oklab, var(--g) 58%, var(--s2)) 44%, color-mix(in oklab, var(--g) 46%, var(--s3)) 100%)',
    };
  }
  return {
    background:
      'linear-gradient(145deg, color-mix(in oklab, var(--t1) 14%, var(--s3)) 0%, color-mix(in oklab, var(--t3) 28%, var(--s2)) 100%)',
  };
}

function ModuleHeroVisual({ index, status }: { index: number; status: ExtendedStatus }) {
  const scene = MODULE_CARD_SCENES[Math.min(index, MODULE_CARD_SCENES.length - 1)];
  const { Icon } = scene;
  const vivid = status === 'active' || status === 'completed';
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden" style={moduleHeroStyle(status)}>
      <div className={cn('pointer-events-none absolute inset-0', vivid ? 'opacity-[0.055]' : 'opacity-[0.085]')} style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.55) 1px, transparent 0)', backgroundSize: '22px 22px' }} aria-hidden />
      <div className={cn('pointer-events-none absolute inset-0 bg-gradient-to-br via-transparent', vivid ? 'from-white/[0.12] to-black/10' : 'from-white/[0.06] to-black/20')} aria-hidden />
      <span className="absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-widest" style={{ color: vivid ? 'rgba(255,255,255,0.42)' : 'color-mix(in oklab, var(--t3) 80%, transparent)' }}>
        {String(index + 1).padStart(2, '0')}
      </span>
      <Icon className="relative z-[1] h-11 w-11 transition-transform duration-300 ease-out group-hover:scale-110 sm:h-12 sm:w-12" style={{ color: vivid ? 'rgba(255,255,255,0.9)' : 'color-mix(in oklab, var(--t2) 75%, var(--t1))', strokeWidth: 1.5 }} />
    </div>
  );
}

function resolveStatus(index: number, modules: ModuleSummary[]): ExtendedStatus {
  const mod = modules[index];
  if (!mod) return 'locked';
  if (mod.progress_status === 'completed') return 'completed';
  const nextId = modules.find((m) => m.progress_status !== 'completed')?.id;
  return mod.id === nextId ? 'active' : 'locked';
}

export function SalesModuleCardsGrid({
  modules,
  maxCards,
  lockIncomplete = false,
  compact = false,
  onOpenModule,
}: {
  modules: ModuleSummary[];
  maxCards?: number;
  lockIncomplete?: boolean;
  compact?: boolean;
  onOpenModule: (moduleId: string) => void;
}) {
  const count = maxCards
    ? Math.min(maxCards, MODULE_CARD_SCENES.length)
    : Math.min(modules.length, MODULE_CARD_SCENES.length);
  const display = Array.from({ length: count }, (_, i) => i);
  const nextIncompleteIndex = modules.findIndex((m) => m.progress_status !== 'completed');
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-4 lg:gap-6',
        compact && 'gap-3 sm:gap-4 lg:gap-4',
      )}
    >
      {display.map((index) => {
        const mod = modules[index];
        const status = resolveStatus(index, modules);
        const isLocked = !mod || status === 'locked' || (lockIncomplete && status === 'active');
        const blocksTotal = mod?.blocks_total ?? 0;
        const blocksDone = mod?.progress_status === 'completed' ? blocksTotal : (mod?.blocks_completed ?? 0);
        const modulePct = blocksTotal > 0 ? Math.round((blocksDone / blocksTotal) * 100) : 0;
        const scene = MODULE_CARD_SCENES[index];
        const label = mod?.title?.trim() ? mod.title : scene.name;
        const lockHint =
          index === nextIncompleteIndex + 1
            ? 'Finish current module to unlock'
            : index > nextIncompleteIndex + 1
              ? 'Progress further to unlock'
              : 'Unavailable';
        return (
          <button
            key={mod?.id ?? `module-${index}`}
            type="button"
            disabled={isLocked || !mod}
            onClick={() => mod && onOpenModule(mod.id)}
            className={cn(
              'group flex h-full min-h-[220px] flex-col overflow-hidden rounded-2xl border text-left transition-all duration-200',
              compact && 'min-h-[168px] rounded-xl',
              'border-[color:var(--line2)] bg-[color:var(--bg)] shadow-[0_12px_40px_-28px_rgba(0,0,0,0.55)]',
              status === 'active' && 'border-[color:var(--bb)] ring-1 ring-[color:var(--bb)] shadow-[0_16px_44px_-24px_color-mix(in_oklab,var(--blue)_40%,transparent)]',
              isLocked && 'cursor-not-allowed opacity-[0.72]',
              !isLocked && 'hover:border-[color:var(--line2)] hover:shadow-[0_18px_48px_-26px_rgba(0,0,0,0.65)]',
            )}
          >
            <div className={cn('relative aspect-[5/6] w-full shrink-0 overflow-hidden bg-[color:var(--bg)]', compact && 'aspect-[3/4]')}>
              <ModuleHeroVisual index={index} status={status} />
              {isLocked ? (
                <div className="pointer-events-none absolute right-2 top-2 z-[2] flex h-7 w-7 items-center justify-center rounded-[9px] border border-white/15 bg-black/35 text-white/80 backdrop-blur-sm" aria-hidden>
                  <Lock className="h-3.5 w-3.5" strokeWidth={2} />
                </div>
              ) : null}
            </div>
            <div className={cn('flex flex-1 flex-col justify-center border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4', compact && 'px-3 py-3')}>
              <p className={cn('text-[13px] font-bold leading-snug tracking-[-0.02em]', compact && 'text-[12px]', isLocked ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]')}>
                <span className="tabular-nums text-[color:var(--t2)]">{String(index + 1).padStart(2, '0')}</span>
                <span className="text-[color:var(--line2)]"> — </span>
                <span>{label}</span>
              </p>
              {mod ? (
                <div className={cn('mt-2.5', compact && 'mt-2')}>
                  <div className={cn('mb-1 flex items-center justify-between text-[10px] font-medium text-[color:var(--t3)]', compact && 'text-[9px]')}>
                    <span>{blocksTotal > 0 ? `${blocksDone}/${blocksTotal} blocks` : 'No blocks yet'}</span>
                    <span className="tabular-nums">{modulePct}%</span>
                  </div>
                  <div className={cn('h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]', compact && 'h-1')}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(0, Math.min(100, modulePct))}%`,
                        backgroundColor:
                          status === 'completed'
                            ? 'var(--g)'
                            : status === 'active'
                              ? 'var(--blue)'
                              : 'color-mix(in oklab, var(--t3) 45%, var(--line2))',
                      }}
                    />
                  </div>
                </div>
              ) : null}
              {isLocked ? (
                <p className={cn('mt-2 text-[10px] text-[color:var(--t3)]', compact && 'text-[9px]')}>{lockHint}</p>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}

