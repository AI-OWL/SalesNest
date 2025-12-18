'use client';

/**
 * XP Line Chart Component
 * 
 * A clean, professional line/area chart for displaying XP timeline data
 */
import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface XPDataPoint {
  date: string;
  xp: number;
}

interface XPLineChartProps {
  data: XPDataPoint[];
  className?: string;
  height?: number;
}

export function XPLineChart({ data, className, height = 200 }: XPLineChartProps) {
  const maxXp = useMemo(() => Math.max(...data.map((p) => p.xp), 1), [data]);
  const minXp = useMemo(() => Math.min(...data.map((p) => p.xp), 0), [data]);
  const xpRange = maxXp - minXp || 1;

  // Chart dimensions (using fixed viewBox for proper scaling)
  const chartPadding = useMemo(() => ({ top: 20, right: 20, bottom: 40, left: 50 }), []);
  const chartWidth = 800;
  const chartHeight = height;
  const plotWidth = chartWidth - chartPadding.left - chartPadding.right;
  const plotHeight = chartHeight - chartPadding.top - chartPadding.bottom;

  // Generate points for the line
  const points = useMemo(() => {
    return data.map((point, index) => {
      const x = chartPadding.left + (index / (data.length - 1 || 1)) * plotWidth;
      const y = chartPadding.top + plotHeight - ((point.xp - minXp) / xpRange) * plotHeight;
      return { ...point, x, y, index };
    });
  }, [data, plotWidth, plotHeight, minXp, xpRange, chartPadding]);

  // Generate area path
  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const bottomY = chartPadding.top + plotHeight;
    
    let path = `M ${points[0].x} ${bottomY}`;
    points.forEach((point) => {
      path += ` L ${point.x} ${point.y}`;
    });
    path += ` L ${points[points.length - 1].x} ${bottomY} Z`;
    return path;
  }, [points, plotHeight, chartPadding]);

  // Generate line path
  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    
    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      path += ` L ${points[i].x} ${points[i].y}`;
    }
    return path;
  }, [points]);

  // Y-axis labels
  const yAxisLabels = useMemo(() => {
    const steps = 5;
    const labels = [];
    for (let i = 0; i <= steps; i++) {
      const value = minXp + (xpRange * i) / steps;
      const y = chartPadding.top + plotHeight - (i / steps) * plotHeight;
      labels.push({ value: Math.round(value), y });
    }
    return labels;
  }, [minXp, xpRange, plotHeight, chartPadding]);

  return (
    <div className={cn('w-full', className)} style={{ height: `${height}px` }}>
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="w-full h-full"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Gradient definition */}
        <defs>
          <linearGradient id="xpGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.4" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {yAxisLabels.map((label, idx) => (
          <line
            key={idx}
            x1={chartPadding.left}
            y1={label.y}
            x2={chartWidth - chartPadding.right}
            y2={label.y}
            stroke="currentColor"
            strokeWidth="0.5"
            className="text-border/20"
            strokeDasharray="2 2"
          />
        ))}

        {/* Y-axis labels */}
        {yAxisLabels.map((label, idx) => (
          <text
            key={idx}
            x={chartPadding.left - 10}
            y={label.y + 4}
            textAnchor="end"
            className="text-[10px] fill-muted-foreground font-medium"
          >
            {label.value}
          </text>
        ))}

        {/* Area fill */}
        <motion.path
          d={areaPath}
          fill="url(#xpGradient)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8 }}
        />

        {/* Line */}
        <motion.path
          d={linePath}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: 'easeInOut' }}
        />

        {/* Data points */}
        {points.map((point, idx) => {
          const isToday = new Date(point.date).toDateString() === new Date().toDateString();
          return (
            <g key={idx} className="group">
              {/* Hover circle (invisible but captures hover) */}
              <circle
                cx={point.x}
                cy={point.y}
                r="8"
                fill="transparent"
                className="cursor-pointer"
              />
              {/* Visible point */}
              <motion.circle
                cx={point.x}
                cy={point.y}
                r={isToday ? 5 : 4}
                fill="hsl(var(--primary))"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: idx * 0.05 + 0.8, duration: 0.3 }}
                className={cn(
                  isToday && 'ring-2 ring-primary/50'
                )}
              />
              {/* Tooltip on hover */}
              <g className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <rect
                  x={point.x - 20}
                  y={point.y - 30}
                  width="40"
                  height="20"
                  rx="4"
                  fill="hsl(var(--foreground))"
                  className="opacity-90"
                />
                <text
                  x={point.x}
                  y={point.y - 16}
                  textAnchor="middle"
                  className="text-[10px] fill-background font-semibold"
                >
                  {point.xp} XP
                </text>
              </g>
            </g>
          );
        })}

        {/* X-axis labels (dates) */}
        {points.map((point, idx) => {
          // Show every other date to avoid crowding
          if (data.length > 10 && idx % 2 !== 0 && idx !== points.length - 1) return null;
          
          const isToday = new Date(point.date).toDateString() === new Date().toDateString();
          const date = new Date(point.date);
          const labelY = chartPadding.top + plotHeight + 15;
          
          return (
            <text
              key={idx}
              x={point.x}
              y={labelY}
              textAnchor="middle"
              className={cn(
                'text-[10px] font-medium',
                isToday ? 'fill-primary' : 'fill-muted-foreground'
              )}
            >
              {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
