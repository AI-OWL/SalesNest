"use client";

import { useMemo, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { ClipboardPen } from "lucide-react";
import type { NoteIcpVerifyScreen } from "../screenFlowTypes";
import { mockNoteIcpVerifyPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";
const MIN_LEN = 5;

export interface NoteIcpVerifyProps {
  screen: NoteIcpVerifyScreen;
  onComplete: () => void;
}

export function NoteIcpVerify({ screen, onComplete }: NoteIcpVerifyProps) {
  const fields = useMemo(() => {
    const f = screen.payload?.fields;
    if (f?.length) return f;
    return mockNoteIcpVerifyPayload.fields;
  }, [screen.payload?.fields]);

  const promptText =
    screen.payload?.promptText?.trim() || mockNoteIcpVerifyPayload.promptText;

  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(fields.map((_, i) => [i, ""])),
  );

  const allValid = fields.every((_, i) => (values[i] ?? "").trim().length >= MIN_LEN);

  const setField = useCallback((i: number, v: string) => {
    setValues((prev) => ({ ...prev, [i]: v }));
  }, []);

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "24px 18px 100px",
        width: "100%",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        style={{
          width: "100%",
          maxWidth: 440,
          borderRadius: 18,
          border: "1px solid hsl(var(--border))",
          background: "hsl(var(--muted) / 0.2)",
          padding: "22px 20px 20px",
          boxShadow: "0 8px 32px hsl(var(--foreground) / 0.05)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
          <div
            style={{
              flexShrink: 0,
              width: 40,
              height: 40,
              borderRadius: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "hsl(var(--card))",
              border: "1px solid hsl(var(--border))",
              color: "hsl(var(--muted-foreground))",
            }}
          >
            <ClipboardPen size={20} strokeWidth={1.75} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.55rem",
                letterSpacing: "0.18em",
                fontWeight: 800,
                color: "hsl(var(--muted-foreground))",
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              Quick checkpoint
            </div>
            <p
              style={{
                margin: 0,
                fontFamily: fontApp,
                fontSize: "0.92rem",
                lineHeight: 1.5,
                fontWeight: 600,
                color: "hsl(var(--foreground))",
              }}
            >
              {promptText}
            </p>
            <p
              style={{
                margin: "10px 0 0",
                fontFamily: fontApp,
                fontSize: "0.72rem",
                lineHeight: 1.45,
                color: "hsl(var(--muted-foreground))",
              }}
            >
              This is not scored — just anchor how you think before the next activities.
            </p>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {fields.map((f, i) => (
            <label key={i} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  color: "hsl(var(--muted-foreground))",
                  textTransform: "uppercase",
                }}
              >
                {f.label}
              </span>
              <textarea
                value={values[i] ?? ""}
                onChange={(e) => setField(i, e.target.value)}
                placeholder={f.placeholder}
                rows={2}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  borderRadius: 12,
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--card))",
                  padding: "12px 14px",
                  fontFamily: fontApp,
                  fontSize: "0.84rem",
                  lineHeight: 1.45,
                  color: "hsl(var(--foreground))",
                  resize: "vertical",
                  minHeight: 56,
                }}
              />
            </label>
          ))}
        </div>

        <motion.button
          type="button"
          disabled={!allValid}
          whileHover={allValid ? { scale: 1.02 } : {}}
          whileTap={allValid ? { scale: 0.98 } : {}}
          onClick={() => onComplete()}
          style={{
            marginTop: 20,
            width: "100%",
            borderRadius: 14,
            padding: "14px 16px",
            fontFamily: fontApp,
            fontWeight: 800,
            fontSize: "0.88rem",
            letterSpacing: "0.06em",
            border: "none",
            cursor: allValid ? "pointer" : "not-allowed",
            opacity: allValid ? 1 : 0.45,
            background: allValid ? "hsl(var(--hatch-flow-accent))" : "hsl(var(--muted))",
            color: allValid ? "hsl(var(--hatch-flow-accent-foreground))" : "hsl(var(--muted-foreground))",
          }}
        >
          Continue
        </motion.button>
      </motion.div>
    </div>
  );
}
