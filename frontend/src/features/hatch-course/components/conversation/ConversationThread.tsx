'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ConversationThreadProps {
  children: ReactNode;
  className?: string;
}

export function ConversationThread({
  children,
  className,
}: ConversationThreadProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [children]);

  return (
    <div
      className={cn(
        'flex flex-col gap-4 overflow-y-auto',
        className
      )}
    >
      {children}
      <div ref={bottomRef} />
    </div>
  );
}
