'use client';

import { useEffect, useRef } from 'react';
import { authFetch } from '@/lib/api/authFetch';

const INTERVAL_MS = 30_000;

export function useLessonTimeHeartbeat(args: {
  moduleId: string;
  blockId?: string | null;
  activityType: 'reading' | 'quiz' | 'voice' | 'practice' | null;
  enrollmentId?: string | null;
}) {
  const argsRef = useRef(args);
  argsRef.current = args;

  useEffect(() => {
    if (!args.moduleId || !args.activityType) return;

    const send = (seconds: number) => {
      const current = argsRef.current;
      if (!current.activityType || seconds < 1) return;
      void authFetch('/api/hatch/learn/time', {
        method: 'POST',
        body: JSON.stringify({
          seconds,
          activity_type: current.activityType,
          module_id: current.moduleId,
          block_id: current.blockId || undefined,
          enrollment_id: current.enrollmentId || undefined,
        }),
      });
    };

    const id = window.setInterval(() => send(Math.round(INTERVAL_MS / 1000)), INTERVAL_MS);
    const onHide = () => {
      if (document.visibilityState === 'hidden') send(15);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
      send(15);
    };
  }, [args.moduleId, args.blockId, args.activityType, args.enrollmentId]);
}
