'use client';

import { cn } from '@/lib/utils';

export type SkProps = {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  className?: string;
  style?: React.CSSProperties;
};

const shell = {
  bg: 'var(--bg-1)',
  border: '1px solid var(--border-1)',
} as const;

export function SkText({
  width = '100%',
  height = 12,
  borderRadius = 4,
  className,
  style,
}: SkProps) {
  return (
    <div
      className={cn('sn-sk', className)}
      style={{ width, height, borderRadius, flexShrink: 0, ...style }}
    />
  );
}

export function SkCircle({ size = 32, className, style }: Pick<SkProps, 'className' | 'style'> & { size?: number }) {
  return (
    <div
      className={cn('sn-sk-circle', className)}
      style={{ width: size, height: size, flexShrink: 0, ...style }}
    />
  );
}

export function SkRect({
  width = '100%',
  height = 40,
  borderRadius = 8,
  className,
  style,
}: SkProps) {
  return (
    <div
      className={cn('sn-sk', className)}
      style={{ width, height, borderRadius, flexShrink: 0, ...style }}
    />
  );
}

export function SkCard({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={className}
      style={{
        background: shell.bg,
        border: shell.border,
        borderRadius: 11,
        padding: '16px 18px',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function SkBar({ width = 80, height = 4, className, style }: SkProps) {
  return (
    <div
      className={cn('sn-sk', className)}
      style={{ width, height, borderRadius: 99, flexShrink: 0, ...style }}
    />
  );
}

export type LoadingStatusProps = {
  page: string;
  detail: string;
};

export function LoadingStatus({ page, detail }: LoadingStatusProps) {
  return (
    <div className="sn-loading-status">
      <div className="sn-loading-dot" aria-hidden />
      <span className="sn-loading-label">
        Loading <strong>{page}</strong> , {detail}
      </span>
    </div>
  );
}

export function SnLoadingBar({ fullWidth }: { fullWidth?: boolean }) {
  return (
    <div
      className={cn('sn-loading-bar', fullWidth && 'sn-loading-bar--full')}
      aria-hidden
      role="presentation"
    />
  );
}
