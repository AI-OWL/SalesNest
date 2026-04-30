'use client';

import type { ComponentType, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, FileText, Settings, Upload, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export type ActivityIcon = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

export interface ActivityItem {
  id: string;
  icon: ActivityIcon;
  message: ReactNode;
  timestamp: string;
  iconColorClass?: string;
}

export interface RecentActivityFeedProps {
  activities: ActivityItem[];
  cardTitle?: string;
  className?: string;
}

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' as const } },
  exit: { opacity: 0, x: -20, transition: { duration: 0.2, ease: 'easeIn' as const } },
};

/**
 * Animated recent-activity list for admin-style dashboards.
 * Styling follows workspace tokens when wrapped in a themed parent; Card uses theme `bg-card`.
 */
export function RecentActivityFeed({ activities, cardTitle = 'Recent activity', className }: RecentActivityFeedProps) {
  return (
    <Card className={cn('h-full gap-0 py-0 ring-1 ring-[color:var(--line)]', className)} size="sm">
      <CardHeader className="border-b border-[color:var(--line)] px-4 pb-3 pt-4">
        <CardTitle className="text-base font-semibold tracking-tight text-[color:var(--t1)]">{cardTitle}</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0 pt-0">
        {activities.length === 0 ? (
          <div className="px-4 py-6 text-center text-[12px] text-[color:var(--t3)]">No recent activity to display.</div>
        ) : (
          <motion.div layout className="divide-y divide-[color:var(--line)]">
            <AnimatePresence initial={false}>
              {activities.map((activity) => {
                const Icon = activity.icon;
                return (
                  <motion.div
                    key={activity.id}
                    variants={itemVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    layout
                    className="flex items-start gap-3 px-4 py-3 transition-colors duration-200 hover:bg-[color:var(--s3)]/50"
                  >
                    <div
                      className={cn(
                        'flex shrink-0 rounded-full p-1.5',
                        activity.iconColorClass || 'bg-[color:var(--s4)] text-[color:var(--t3)]',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="text-[13px] font-medium leading-snug text-[color:var(--t1)]">{activity.message}</p>
                      <p className="text-[11px] text-[color:var(--t3)]">{activity.timestamp}</p>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}

const initialActivities: ActivityItem[] = [
  {
    id: '1',
    icon: UserPlus,
    message: (
      <>
        New user <span className="font-semibold text-[color:var(--t1)]">John Doe</span> registered.
      </>
    ),
    timestamp: 'Just now',
    iconColorClass: 'bg-[color:rgba(79,142,247,0.15)] text-[color:var(--blue)]',
  },
  {
    id: '2',
    icon: Settings,
    message: 'System configuration updated by Admin.',
    timestamp: '5 minutes ago',
    iconColorClass: 'bg-[rgba(255,159,10,0.12)] text-[color:var(--a)]',
  },
  {
    id: '3',
    icon: FileText,
    message: (
      <>
        Report <span className="font-semibold text-[color:var(--t1)]">Monthly Sales</span> generated.
      </>
    ),
    timestamp: '1 hour ago',
  },
  {
    id: '4',
    icon: Upload,
    message: 'Data import from CRM completed successfully.',
    timestamp: '3 hours ago',
    iconColorClass: 'bg-[color:var(--gt)] text-[color:var(--g)]',
  },
];

/** Demo with simulated add/remove; use in Storybook or a dev page only. */
export function DashboardActivitiesDemo() {
  const [activities, setActivities] = useState<ActivityItem[]>(initialActivities);

  useEffect(() => {
    const timer = setTimeout(() => {
      setActivities((prev) => [
        {
          id: '5',
          icon: Bell,
          message: 'New support ticket #1234 assigned.',
          timestamp: 'Just now',
          iconColorClass: 'bg-[rgba(168,64,232,0.14)] text-violet-300',
        },
        ...prev,
      ]);
    }, 3000);

    const removeTimer = setTimeout(() => {
      setActivities((prev) => prev.filter((item) => item.id !== '3'));
    }, 6000);

    return () => {
      clearTimeout(timer);
      clearTimeout(removeTimer);
    };
  }, []);

  return (
    <div className="mx-auto max-w-lg rounded-xl border border-[color:var(--line)] bg-[color:var(--bg)] p-6 shadow-lg">
      <h3 className="mb-4 text-lg font-semibold text-[color:var(--t1)]">Admin dashboard activities</h3>
      <RecentActivityFeed activities={activities} />
      <p className="mt-4 text-[11px] leading-relaxed text-[color:var(--t3)]">
        Demo: one item is added after 3s; another is removed after 6s.
      </p>
    </div>
  );
}

export default RecentActivityFeed;
