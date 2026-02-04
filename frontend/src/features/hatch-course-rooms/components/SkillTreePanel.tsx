'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  MessageCircle,
  Headphones,
  Shield,
  TrendingUp,
  Target,
  ListChecks,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SkillProgress, SkillId } from '../skills';

const SKILL_ICONS: Record<SkillId, LucideIcon> = {
  discovery: MessageCircle,
  listening: Headphones,
  objections: Shield,
  value_framing: TrendingUp,
  closing: Target,
  next_steps: ListChecks,
};

export interface SkillTreePanelProps {
  skills: SkillProgress[];
  className?: string;
  /** Optional ref target for scroll-into-view (e.g. id for scroll-margin). */
  id?: string;
}

export function SkillTreePanel({ skills, className, id }: SkillTreePanelProps) {
  const foundation = skills.filter((s) => s.level > 0 || s.progress > 0);
  const displayList = foundation.length >= 4 ? foundation : skills.slice(0, 6);

  return (
    <Card
      id={id}
      className={cn(
        'rounded-2xl border border-border bg-card shadow-soft scroll-mt-24',
        className
      )}
    >
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">Skill Tree</CardTitle>
        <p className="text-xs text-muted-foreground">
          Competency dashboard — skills grow as you complete missions.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        {displayList.map((skill) => {
          const Icon = SKILL_ICONS[skill.id];
          const hasProgress = skill.level > 0 || skill.progress > 0;
          return (
            <div
              key={skill.id}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3 transition-colors',
                hasProgress
                  ? 'border-primary/20 bg-primary/5 shadow-sm'
                  : 'border-border bg-muted/20'
              )}
            >
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                  hasProgress ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {skill.label}
                  </span>
                  <Badge
                    variant={hasProgress ? 'default' : 'secondary'}
                    className="shrink-0 text-xs"
                  >
                    Lv {skill.level}
                  </Badge>
                </div>
                <Progress
                  value={Math.min(100, skill.progress)}
                  className="mt-1.5 h-1.5 rounded-full"
                />
                {skill.earnedToday != null && skill.earnedToday > 0 && (
                  <span className="mt-1 block text-xs text-success">
                    +{skill.earnedToday} earned today
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
