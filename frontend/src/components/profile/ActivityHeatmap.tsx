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

  // Get color for activity level
  const getColor = (level: number) => {
    switch (level) {
      case 0:
        return 'bg-gray-200 dark:bg-gray-800'; // No activity
      case 1:
        return 'bg-green-200 dark:bg-green-900'; // Very light green (login only)
      case 2:
        return 'bg-green-400 dark:bg-green-700'; // Light green (0.5-1h)
      case 3:
        return 'bg-green-600 dark:bg-green-600'; // Medium green (1-2h)
      case 4:
        return 'bg-green-800 dark:bg-green-500'; // Dark green (>2h)
      default:
        return 'bg-gray-200 dark:bg-gray-800';
    }
  };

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
            className="text-xs text-muted-foreground"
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
            <div key={idx} className="h-3 text-xs text-muted-foreground w-8 text-right">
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
                      isFuture ? 'bg-gray-100 dark:bg-gray-900' : getColor(level)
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
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span>Less</span>
        <div className="flex gap-1">
          <div className="w-3 h-3 rounded-sm bg-gray-200 dark:bg-gray-800" />
          <div className="w-3 h-3 rounded-sm bg-green-200 dark:bg-green-900" />
          <div className="w-3 h-3 rounded-sm bg-green-400 dark:bg-green-700" />
          <div className="w-3 h-3 rounded-sm bg-green-600 dark:bg-green-600" />
          <div className="w-3 h-3 rounded-sm bg-green-800 dark:bg-green-500" />
        </div>
        <span>More</span>
      </div>
    </div>
  );
}

