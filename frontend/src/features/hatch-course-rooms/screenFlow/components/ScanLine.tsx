"use client";

export type ScanLineVariant = "horizontal" | "vertical";

export interface ScanLineProps {
  variant?: ScanLineVariant;
  className?: string;
}

const KEYFRAMES = `
@keyframes scanLineHorizontal {
  0%   { opacity: 0.8; transform: translateX(-100%); }
  100% { opacity: 0; transform: translateX(100%); }
}
@keyframes scanLineVertical {
  0%   { transform: translateY(0); opacity: 0.5; }
  100% { transform: translateY(300px); opacity: 0; }
}
`;

export function ScanLine({ variant = "horizontal", className }: ScanLineProps) {
  const isHorizontal = variant === "horizontal";

  return (
    <>
      <style>{KEYFRAMES}</style>
      <span
        aria-hidden
        className={className}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: isHorizontal ? 0 : undefined,
          width: isHorizontal ? "100%" : 2,
          height: isHorizontal ? 1 : 2,
          background: isHorizontal
            ? "linear-gradient(90deg, transparent 0%, hsl(var(--primary)) 50%, transparent 100%)"
            : "linear-gradient(90deg, transparent, hsl(var(--primary)), transparent)",
          animation: isHorizontal
            ? "scanLineHorizontal 1.2s ease-out 1 both"
            : "scanLineVertical 3s linear infinite",
          pointerEvents: "none",
          zIndex: 10,
          opacity: isHorizontal ? 1 : 0.5,
        }}
      />
    </>
  );
}
