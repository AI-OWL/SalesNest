'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Exit → swap → enter on pathname change so route switches don’t “flash”
 * (old content fades/slides out briefly, then new content enters).
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const childrenRef = useRef(children);
  childrenRef.current = children;

  const [displayChildren, setDisplayChildren] = useState(children);
  const [transitionStage, setTransitionStage] = useState<'enter' | 'exit'>('enter');
  const prevPathname = useRef(pathname);

  useEffect(() => {
    if (pathname === prevPathname.current) {
      setDisplayChildren(childrenRef.current);
      return;
    }
    setTransitionStage('exit');
    const exitTimer = window.setTimeout(() => {
      setDisplayChildren(childrenRef.current);
      setTransitionStage('enter');
      prevPathname.current = pathname;
    }, 120);
    return () => window.clearTimeout(exitTimer);
  }, [pathname]);

  return (
    <div
      className={`page-transition-wrapper ${transitionStage}`}
      style={{ minHeight: '100%' }}
    >
      {displayChildren}
    </div>
  );
}
