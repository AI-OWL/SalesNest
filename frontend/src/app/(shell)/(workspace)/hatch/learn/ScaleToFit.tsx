'use client';

import { useLayoutEffect, useRef, useState } from 'react';

interface ScaleToFitProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Scales its children to fit within the container so the entire page fits in one view (no scroll).
 */
export function ScaleToFit({ children, className = '' }: ScaleToFitProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const naturalSizeRef = useRef<{ w: number; h: number } | null>(null);
  const [fit, setFit] = useState<{ scale: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const update = () => {
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      const contentW = naturalSizeRef.current?.w ?? content.offsetWidth;
      const contentH = naturalSizeRef.current?.h ?? content.offsetHeight;
      if (contentW <= 0 || contentH <= 0) return;
      if (!naturalSizeRef.current) naturalSizeRef.current = { w: contentW, h: contentH };
      const scale = Math.min(cw / contentW, ch / contentH, 1);
      setFit({ scale, w: naturalSizeRef.current.w, h: naturalSizeRef.current.h });
    };

    naturalSizeRef.current = null;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(container);
    return () => ro.disconnect();
  }, [children]);

  if (!fit || fit.scale >= 1) {
    return (
      <div ref={containerRef} className={className} style={{ height: '100%', minHeight: 0, overflow: 'hidden' }}>
        <div ref={contentRef} style={{ display: 'inline-block' }}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={className} style={{ height: '100%', minHeight: 0, overflow: 'hidden', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
      <div style={{ position: 'relative', width: fit.w * fit.scale, height: fit.h * fit.scale, overflow: 'hidden', flexShrink: 0 }}>
        <div
          ref={contentRef}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: fit.w,
            height: fit.h,
            transform: `scale(${fit.scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
