'use client';

/**
 * ActivityHeatmap - LeetCode-style calendar heatmap showing daily activity
 */
import { useMemo } from 'react';
import { ActivityData } from '@/features/gamification/api';
import { cn } from '@/lib/utils';

interface ActivityHeatmapProps {
  activities: ActivityData[];
  startDate: string;
  endDate: string;
  className?: string;
}

export function ActivityHeatmap({
  activities,
  startDate,
  endDate,
  className,
}: ActivityHeatmapProps) {
  // Create a map for quick lookup
  const activityMap = useMemo(() => {
    const map = new Map<string, ActivityData>();
    activities.forEach(activity => {
      map.set(activity.date, activity);
    });
    return map;
  }, [activities]);

  // Generate calendar weeks
  const weeks = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const weeks: Date[][] = [];
    let currentWeek: Date[] = [];
    let currentDate = new Date(start);

    // Start from the first Monday before or on start date
    const dayOfWeek = currentDate.getDay();
    const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    currentDate.setDate(currentDate.getDate() - daysToMonday);

    while (currentDate <= end) {
      currentWeek.push(new Date(currentDate));
      if (currentWeek.length === 7) {
        weeks.push([...currentWeek]);
        currentWeek = [];
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
    if (currentWeek.length > 0) {
      weeks.push(currentWeek);
    }

    return weeks;
  }, [startDate, endDate]);

  const LEVEL_CLASS: Record<number, string> = {
    0: 'bg-[color:var(--s4)]',
    1: 'bg-[color:color-mix(in_oklab,var(--blue)_22%,var(--s4))]',
    2: 'bg-[color:color-mix(in_oklab,var(--blue)_42%,var(--s4))]',
    3: 'bg-[color:color-mix(in_oklab,var(--blue)_62%,var(--s4))]',
    4: 'bg-[color:var(--blue)]',
  };

  const getColor = (level: number) => LEVEL_CLASS[level] ?? LEVEL_CLASS[0];

  // Get tooltip text
  const getTooltip = (activity: ActivityData | undefined, date: Date) => {
    if (!activity || activity.level === 0) {
      return `No activity on ${date.toLocaleDateString()}`;
    }
    const parts: string[] = [];
    if (activity.login) parts.push('Logged in');
    if (activity.training_sessions > 0) {
      parts.push(`${activity.training_sessions} training session${activity.training_sessions > 1 ? 's' : ''}`);
    }
    if (activity.total_hours > 0) {
      parts.push(`${activity.total_hours.toFixed(1)}h spent`);
    }
    return `${date.toLocaleDateString()}: ${parts.join(', ')}`;
  };

  // Month labels
  const monthLabels = useMemo(() => {
    const months: { month: string; weekIndex: number }[] = [];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    let lastMonth = -1;
    weeks.forEach((week, weekIndex) => {
      if (week.length > 0) {
        const firstDay = week[0];
        const month = firstDay.getMonth();
        if (month !== lastMonth) {
          months.push({ month: monthNames[month], weekIndex });
          lastMonth = month;
        }
      }
    });
    return months;
  }, [weeks]);

  return (
    <div className={cn('space-y-4', className)}>
      {/* Month labels */}
      <div className="flex items-start gap-1 pl-8">
        {monthLabels.map(({ month, weekIndex }) => (
          <div
            key={`${month}-${weekIndex}`}
            className="text-[10px] font-medium text-[color:var(--t3)]"
            style={{ marginLeft: weekIndex === 0 ? 0 : `${weekIndex * 14}px` }}
          >
            {month}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="flex gap-1">
        {/* Day labels */}
        <div className="flex flex-col gap-1 pt-2">
          {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((day, idx) => (
            <div key={idx} className="h-3 w-8 text-right text-[10px] font-medium text-[color:var(--t3)]">
              {day}
            </div>
          ))}
        </div>

        {/* Weeks */}
        <div className="flex gap-1">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="flex flex-col gap-1">
              {week.map((date, dayIndex) => {
                const dateStr = date.toISOString().split('T')[0];
                const activity = activityMap.get(dateStr);
                const level = activity?.level ?? 0;
                const isFuture = date > new Date();

                return (
                  <div
                    key={`${weekIndex}-${dayIndex}`}
                    className={cn(
                      'w-3 h-3 rounded-sm transition-all hover:scale-125 cursor-pointer',
                      isFuture ? 'bg-[color:var(--s3)] opacity-40' : getColor(level)
                    )}
                    title={getTooltip(activity, date)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 text-[10px] font-medium text-[color:var(--t3)]">
        <span>Less</span>
        <div className="flex gap-1">
          {[0, 1, 2, 3, 4].map((lvl) => (
            <div key={lvl} className={cn('h-3 w-3 rounded-sm', getColor(lvl))} />
          ))}
        </div>
        <span>More</span>
      </div>
    </div>
  );
}

