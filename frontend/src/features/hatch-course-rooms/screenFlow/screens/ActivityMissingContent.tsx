"use client";

import { blockLabel } from "@/features/hatch-course/components/moduleStepLabels";

const fontApp = "var(--font-app)";

export interface ActivityMissingContentProps {
  activityType: string;
  onContinue: () => void;
}

export function ActivityMissingContent({ activityType, onContinue }: ActivityMissingContentProps) {
  const label = blockLabel(activityType);

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px 100px",
        width: "100%",
        maxWidth: 520,
        margin: "0 auto",
        textAlign: "center",
        gap: 12,
      }}
    >
      <div
        style={{
          width: "100%",
          borderRadius: 14,
          border: "1px solid var(--line2)",
          background: "var(--s2)",
          padding: "28px 22px",
          boxShadow: "0 8px 26px hsl(var(--foreground) / 0.07)",
        }}
      >
        <p
          style={{
            margin: "0 0 8px",
            fontFamily: fontApp,
            fontSize: "0.72rem",
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: "hsl(var(--muted-foreground))",
          }}
        >
          Practice not ready
        </p>
        <h2
          style={{
            margin: "0 0 10px",
            fontFamily: fontApp,
            fontSize: "1.15rem",
            fontWeight: 800,
            color: "hsl(var(--foreground))",
          }}
        >
          {label} has no content yet
        </h2>
        <p
          style={{
            margin: 0,
            fontFamily: fontApp,
            fontSize: "0.9rem",
            lineHeight: 1.55,
            color: "hsl(var(--muted-foreground))",
          }}
        >
          Lesson content may still be generating, or this step needs to be regenerated in the course editor.
        </p>
      </div>
      <button
        type="button"
        onClick={onContinue}
        style={{
          marginTop: 8,
          padding: "12px 18px",
          borderRadius: 10,
          border: "none",
          background: "var(--blue)",
          color: "white",
          fontFamily: fontApp,
          fontWeight: 700,
          fontSize: "0.88rem",
          cursor: "pointer",
        }}
      >
        Continue
      </button>
    </div>
  );
}
