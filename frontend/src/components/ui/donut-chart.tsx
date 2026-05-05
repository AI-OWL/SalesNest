'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface DonutChartSegment {
  value: number;
  /** Valid CSS color, e.g. hsl(214 95% 40%) or hsl(var(--primary)) */
  color: string;
  label: string;
}

export type DonutChartArc = {
  segment: DonutChartSegment;
  index: number;
  percentage: number;
  strokeDasharray: string;
  strokeDashoffset: number;
};

interface DonutChartProps extends React.HTMLAttributes<HTMLDivElement> {
  data: DonutChartSegment[];
  totalValue?: number;
  size?: number;
  strokeWidth?: number;
  animationDuration?: number;
  animationDelayPerSegment?: number;
  highlightOnHover?: boolean;
  centerContent?: React.ReactNode;
  onSegmentHover?: (segment: DonutChartSegment | null) => void;
  /** Highlights the matching arc when legend (or parent) hovers — keeps ring in sync with list. */
  peerHoveredLabel?: string | null;
}

function buildArcs(
  data: DonutChartSegment[],
  internalTotalValue: number,
  circumference: number,
): DonutChartArc[] {
  let cumulative = 0;
  const out: DonutChartArc[] = [];
  data.forEach((segment, index) => {
    if (segment.value === 0) return;
    const percentage =
      internalTotalValue === 0 ? 0 : (segment.value / internalTotalValue) * 100;
    const strokeDasharray = `${(percentage / 100) * circumference} ${circumference}`;
    const strokeDashoffset = -(cumulative / 100) * circumference;
    cumulative += percentage;
    out.push({ segment, index, percentage, strokeDasharray, strokeDashoffset });
  });
  return out;
}

const DonutChart = React.forwardRef<HTMLDivElement, DonutChartProps>(
  (
    {
      data,
      totalValue: propTotalValue,
      size = 200,
      strokeWidth = 20,
      animationDuration = 1,
      animationDelayPerSegment = 0.05,
      highlightOnHover = true,
      centerContent,
      onSegmentHover,
      peerHoveredLabel,
      className,
      ...props
    },
    ref,
  ) => {
    const [hoveredSegment, setHoveredSegment] = React.useState<DonutChartSegment | null>(null);

    React.useEffect(() => {
      if (peerHoveredLabel === null) setHoveredSegment(null);
    }, [peerHoveredLabel]);

    const internalTotalValue = React.useMemo(
      () => propTotalValue ?? data.reduce((sum, segment) => sum + segment.value, 0),
      [data, propTotalValue],
    );

    const radius = size / 2 - strokeWidth / 2;
    const circumference = 2 * Math.PI * radius;

    const arcs = React.useMemo(
      () => buildArcs(data, internalTotalValue, circumference),
      [data, internalTotalValue, circumference],
    );

    React.useEffect(() => {
      onSegmentHover?.(hoveredSegment);
    }, [hoveredSegment, onSegmentHover]);

    return (
      <div
        ref={ref}
        className={cn('relative flex items-center justify-center', className)}
        style={{ width: size, height: size }}
        {...props}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 overflow-visible"
          aria-hidden
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            className="stroke-[color:var(--line2)]"
            strokeOpacity={0.65}
            strokeWidth={strokeWidth}
          />

          <AnimatePresence>
            {arcs.map(({ segment, index, strokeDasharray, strokeDashoffset }) => {
              const isActive =
                hoveredSegment?.label === segment.label || peerHoveredLabel === segment.label;
              return (
                <motion.circle
                  key={`${segment.label}-${index}`}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="transparent"
                  stroke={segment.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  initial={{ opacity: 0, strokeDashoffset: circumference }}
                  animate={{
                    opacity: 1,
                    strokeDashoffset,
                  }}
                  transition={{
                    opacity: { duration: 0.3, delay: index * animationDelayPerSegment },
                    strokeDashoffset: {
                      duration: animationDuration,
                      delay: index * animationDelayPerSegment,
                      ease: 'easeOut',
                    },
                  }}
                  className={cn(
                    'origin-center transition-transform duration-200',
                    highlightOnHover && 'cursor-pointer',
                  )}
                  style={{
                    filter: isActive ? `drop-shadow(0 0 6px ${segment.color}) brightness(1.08)` : 'none',
                    transform: isActive ? 'scale(1.03)' : 'scale(1)',
                    transition: 'filter 0.2s ease-out, transform 0.2s ease-out',
                  }}
                  onMouseEnter={() => setHoveredSegment(segment)}
                />
              );
            })}
          </AnimatePresence>
        </svg>

        {centerContent ? (
          <div
            className="pointer-events-none absolute flex flex-col items-center justify-center"
            style={{
              width: size - strokeWidth * 2.5,
              height: size - strokeWidth * 2.5,
            }}
          >
            {centerContent}
          </div>
        ) : null}
      </div>
    );
  },
);

DonutChart.displayName = 'DonutChart';

export { DonutChart };
