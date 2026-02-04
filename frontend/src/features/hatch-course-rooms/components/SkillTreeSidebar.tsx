'use client';

import { motion } from 'framer-motion';
import { MessageCircle, Headphones, Shield, Target, ListChecks, Lock, Star } from 'lucide-react';
import { SKILL_CONFIG, type SkillId, type SkillProgress } from '../skills';

const SKILL_ICONS: Record<SkillId, React.ComponentType<{ className?: string; size?: number }>> = {
  discovery: MessageCircle,
  listening: Headphones,
  objections: Shield,
  value_framing: Target,
  closing: Target,
  next_steps: ListChecks,
};

const TIER_LABELS: Record<string, string> = {
  foundation: 'FOUNDATIONAL',
  mid: 'EXECUTION',
  advanced: 'ADVANCED',
};

export interface SkillTreeSidebarProps {
  skills: SkillProgress[];
  className?: string;
}

export function SkillTreeSidebar({ skills, className }: SkillTreeSidebarProps) {
  const masteredCount = skills.filter((s) => s.level > 0 || s.progress > 0).length;
  const totalCount = skills.length;
  const overallProgress = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  const byTier = {
    foundation: skills.filter((s) => SKILL_CONFIG[s.id].tier === 'foundation'),
    mid: skills.filter((s) => SKILL_CONFIG[s.id].tier === 'mid'),
    advanced: skills.filter((s) => SKILL_CONFIG[s.id].tier === 'advanced'),
  };

  return (
    <motion.aside
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4 }}
      className={className}
    >
      <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
        <h3 className="text-sm font-bold uppercase tracking-wider text-white/90">
          Skill Tree
        </h3>
        <p className="mt-1 text-xs text-white/60">
          A sales competence map — complete missions to unlock new skills.
        </p>

        {/* Overall progress */}
        <div className="mt-4 flex items-center gap-3">
          <div className="relative h-14 w-14 shrink-0">
            <svg className="h-14 w-14 -rotate-90" viewBox="0 0 36 36">
              <defs>
                <linearGradient id="sidebar-progress-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#A855F7" />
                  <stop offset="100%" stopColor="#D8B4FE" />
                </linearGradient>
              </defs>
              <path
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                fill="none"
                stroke="rgba(255,255,255,0.15)"
                strokeWidth="2.5"
              />
              <motion.path
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                fill="none"
                stroke="url(#sidebar-progress-gradient)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="100 100"
                initial={{ strokeDashoffset: 100 }}
                animate={{ strokeDashoffset: Math.max(0, 100 - overallProgress) }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white">
              {overallProgress}%
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-[#D8B4FE]" />
              <span className="text-xs font-semibold text-white/90">Rookie</span>
            </div>
            <p className="mt-0.5 text-xs text-white/60">
              You&apos;ve mastered {masteredCount} of {totalCount} core skills.
            </p>
          </div>
        </div>

        {/* Skills by tier */}
        <div className="mt-5 space-y-4">
          {(['foundation', 'mid', 'advanced'] as const).map((tier) => {
            const tierSkills = byTier[tier];
            if (tierSkills.length === 0) return null;
            const tierProgress = tierSkills.filter((s) => s.progress > 0 || s.level > 0).length;
            const tierPct = Math.round((tierProgress / tierSkills.length) * 100);

            return (
              <div key={tier}>
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                  {TIER_LABELS[tier]}
                </p>
                <div className="mt-2 space-y-2">
                  {tierSkills.map((skill) => {
                    const Icon = SKILL_ICONS[skill.id];
                    const locked = skill.level === 0 && skill.progress === 0;
                    return (
                      <div
                        key={skill.id}
                        className={`rounded-lg border px-2.5 py-2 ${
                          locked
                            ? 'border-white/5 bg-white/[0.02]'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {locked ? (
                              <Lock className="h-4 w-4 shrink-0 text-white/30" />
                            ) : (
                              <Icon className="h-4 w-4 shrink-0 text-[#D8B4FE]" />
                            )}
                            <span
                              className={`truncate text-xs font-medium ${
                                locked ? 'text-white/40' : 'text-white/90'
                              }`}
                            >
                              {skill.label}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 text-[10px] font-semibold ${
                              locked ? 'text-white/30' : 'text-[#D8B4FE]'
                            }`}
                          >
                            Lv {skill.level}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#D8B4FE]"
                            initial={{ width: 0 }}
                            animate={{ width: `${skill.progress}%` }}
                            transition={{ duration: 0.5 }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1.5 flex justify-between text-[10px] text-white/40">
                  <span>{tierProgress}/{tierSkills.length} skills</span>
                  <span>{tierPct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </motion.aside>
  );
}
