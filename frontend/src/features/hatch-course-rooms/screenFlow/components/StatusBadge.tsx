"use client";

const PULSE_KEYFRAMES = `
@keyframes statusBadgePulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
`;

export type StatusBadgeVariant = "live" | "solved" | "unsolved" | "closed";

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  label?: string;
  className?: string;
}

const fontApp = "var(--font-app)";

const VARIANT_STYLES: Record<
  StatusBadgeVariant,
  { bg: string; border: string; color: string; dotColor: string }
> = {
  live: {
    bg: "hsl(var(--destructive) / 0.12)",
    border: "hsl(var(--destructive) / 0.3)",
    color: "hsl(var(--destructive))",
    dotColor: "hsl(var(--destructive))",
  },
  solved: {
    bg: "hsl(var(--muted))",
    border: "hsl(var(--border-strong))",
    color: "hsl(var(--foreground))",
    dotColor: "hsl(var(--primary))",
  },
  unsolved: {
    bg: "hsl(var(--destructive) / 0.08)",
    border: "hsl(var(--destructive) / 0.4)",
    color: "hsl(var(--destructive))",
    dotColor: "hsl(var(--destructive))",
  },
  closed: {
    bg: "hsl(var(--destructive) / 0.15)",
    border: "hsl(var(--destructive) / 0.3)",
    color: "hsl(var(--destructive))",
    dotColor: "hsl(var(--destructive))",
  },
};

const DEFAULT_LABELS: Record<StatusBadgeVariant, string> = {
  live: "LIVE",
  solved: "SOLVED",
  unsolved: "UNSOLVED",
  closed: "CASE CLOSED",
};

export function StatusBadge({ variant, label, className }: StatusBadgeProps) {
  const style = VARIANT_STYLES[variant];
  const text = label ?? DEFAULT_LABELS[variant];

  return (
    <>
      <style>{PULSE_KEYFRAMES}</style>
    <div
      className={className}
      style={{
        fontFamily: fontApp,
        fontSize: "0.62rem",
        letterSpacing: "0.12em",
        textTransform: "uppercase",
        padding: "4px 10px",
        borderRadius: 6,
        border: `1px solid ${style.border}`,
        color: style.color,
        background: style.bg,
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
      }}
    >
      <span
        aria-hidden
        style={{
          width: 5,
          height: 5,
          background: style.dotColor,
          borderRadius: "50%",
          flexShrink: 0,
          animation: variant === "solved" ? "none" : "statusBadgePulse 1.5s ease infinite",
        }}
      />
      {text}
    </div>
    </>
  );
}
