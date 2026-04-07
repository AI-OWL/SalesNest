"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { BridgeBuilderScreen } from "../screenFlowTypes";
import { mockBridgeBuilderPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const STEP_LABELS = ["Bridge", "Reason", "Next step"] as const;

function hasJargon(text: string, triggers: string[]): boolean {
  const lower = text.toLowerCase();
  return triggers.some((t) => t && lower.includes(t.toLowerCase()));
}

function countCorrect(
  selected: [number, number, number],
  correctSets: [number[], number[], number[]],
): number {
  let n = 0;
  if (correctSets[0].includes(selected[0])) n += 1;
  if (correctSets[1].includes(selected[1])) n += 1;
  if (correctSets[2].includes(selected[2])) n += 1;
  return n;
}

function verdictLabel(correct: number): string {
  if (correct === 3) return "Opens Doors";
  if (correct === 2) return "Gets a Response";
  return "Gets Ignored";
}

export interface ActivityBridgeBuilderProps {
  screen: BridgeBuilderScreen;
  onComplete: (passed?: boolean) => void;
}

export function ActivityBridgeBuilder({ screen, onComplete }: ActivityBridgeBuilderProps) {
  const p = useMemo(() => {
    const raw = screen.payload;
    if (
      raw?.bridgeOptions?.length &&
      raw?.reasonOptions?.length &&
      raw?.nextStepOptions?.length
    ) {
      return raw;
    }
    return mockBridgeBuilderPayload;
  }, [screen.payload]);

  const [step, setStep] = useState(0);
  const [bridgeIdx, setBridgeIdx] = useState<number | null>(null);
  const [reasonIdx, setReasonIdx] = useState<number | null>(null);
  const [nextIdx, setNextIdx] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const endNotifiedRef = useRef(false);

  const correctSets: [number[], number[], number[]] = [
    p.correctBridgeIds ?? [],
    p.correctReasonIds ?? [],
    p.correctNextStepIds ?? [],
  ];

  const correctCount =
    showResult && bridgeIdx !== null && reasonIdx !== null && nextIdx !== null
      ? countCorrect([bridgeIdx, reasonIdx, nextIdx], correctSets)
      : 0;

  useEffect(() => {
    if (!showResult) {
      endNotifiedRef.current = false;
      return;
    }
    if (endNotifiedRef.current) return;
    endNotifiedRef.current = true;
    onComplete(correctCount >= 2);
  }, [showResult, correctCount, onComplete]);

  const optionsForStep =
    step === 0 ? p.bridgeOptions : step === 1 ? p.reasonOptions : p.nextStepOptions;

  function pickOption(idx: number) {
    if (showResult) return;
    if (step === 0) {
      setBridgeIdx(idx);
      setStep(1);
    } else if (step === 1) {
      setReasonIdx(idx);
      setStep(2);
    } else {
      setNextIdx(idx);
      setShowResult(true);
    }
  }

  const assembled =
    bridgeIdx !== null && reasonIdx !== null && nextIdx !== null
      ? {
          bridge: p.bridgeOptions[bridgeIdx] ?? "",
          reason: p.reasonOptions[reasonIdx] ?? "",
          next: p.nextStepOptions[nextIdx] ?? "",
        }
      : null;

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "20px 18px 100px",
        width: "100%",
      }}
    >
      <div style={{ width: "100%", maxWidth: 480, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ textAlign: "center" }}>
          <div
            style={{
              fontFamily: fontApp,
              fontSize: "0.62rem",
              letterSpacing: "0.2em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
            }}
          >
            Follow-up lab · bridge builder
          </div>
          {!showResult && (
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.78rem",
                color: "hsl(var(--muted-foreground))",
                marginTop: 6,
              }}
            >
              Step {step + 1} of 3 · {STEP_LABELS[step]}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 8, padding: "4px 0" }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background:
                  showResult
                    ? "hsl(var(--hatch-flow-accent) / 0.35)"
                    : i < step
                      ? "hsl(var(--hatch-flow-accent))"
                      : i === step
                        ? "hsl(var(--hatch-flow-highlight))"
                        : "hsl(var(--muted-foreground) / 0.2)",
                boxShadow:
                  !showResult && i === step
                    ? "0 0 0 3px hsl(var(--hatch-flow-highlight) / 0.25)"
                    : undefined,
              }}
            />
          ))}
        </div>

        <motion.div
          style={{
            borderRadius: 18,
            border: "1px solid hsl(var(--border))",
            background: "linear-gradient(165deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.12) 100%)",
            overflow: "hidden",
            boxShadow: "0 10px 36px hsl(var(--foreground) / 0.06)",
          }}
        >
          <div
            style={{
              height: 3,
              background: "linear-gradient(90deg, hsl(var(--hatch-flow-accent)), hsl(var(--muted) / 0.2))",
            }}
          />
          <div style={{ padding: "16px 18px 18px" }}>
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.58rem",
                letterSpacing: "0.14em",
                fontWeight: 800,
                color: "hsl(var(--muted-foreground))",
                textTransform: "uppercase",
                marginBottom: 8,
              }}
            >
              Context · {p.prospectName || "Prospect"}
            </div>
            <p
              style={{
                margin: 0,
                fontFamily: fontApp,
                fontSize: "0.88rem",
                lineHeight: 1.55,
                fontWeight: 500,
                color: "hsl(var(--foreground))",
              }}
            >
              {p.scenario}
            </p>
            {p.lastTouchSummary ? (
              <p
                style={{
                  margin: "12px 0 0",
                  fontFamily: fontApp,
                  fontSize: "0.72rem",
                  lineHeight: 1.5,
                  color: "hsl(var(--muted-foreground))",
                }}
              >
                <span style={{ fontWeight: 800, color: "hsl(var(--foreground) / 0.85)" }}>
                  Last touch:{" "}
                </span>
                {p.lastTouchSummary}
              </p>
            ) : null}
          </div>
        </motion.div>

        <AnimatePresence mode="wait">
          {!showResult && (
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.62rem",
                  letterSpacing: "0.12em",
                  fontWeight: 800,
                  color: "hsl(var(--muted-foreground))",
                  textTransform: "uppercase",
                }}
              >
                Tap one option
              </div>
              {optionsForStep.map((opt, idx) => {
                const jargon = hasJargon(opt, p.jargonTriggers ?? []);
                return (
                  <motion.button
                    key={`${step}-${idx}`}
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => pickOption(idx)}
                    style={{
                      textAlign: "left",
                      borderRadius: 16,
                      padding: "16px 16px 14px",
                      border: "1px solid hsl(var(--border))",
                      background: jargon ? "hsl(var(--destructive) / 0.06)" : "hsl(var(--muted) / 0.2)",
                      borderLeft: jargon ? "4px solid hsl(var(--destructive))" : "1px solid hsl(var(--border))",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {jargon ? (
                      <span
                        style={{
                          fontFamily: fontApp,
                          fontSize: "0.52rem",
                          fontWeight: 800,
                          letterSpacing: "0.12em",
                          color: "hsl(var(--destructive))",
                          textTransform: "uppercase",
                        }}
                      >
                        Jargon detected
                      </span>
                    ) : null}
                    <span
                      style={{
                        fontFamily: fontApp,
                        fontSize: "0.88rem",
                        lineHeight: 1.45,
                        color: "hsl(var(--foreground))",
                        fontWeight: 500,
                      }}
                    >
                      {opt}
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
          )}

          {showResult && assembled && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div
                style={{
                  borderRadius: 20,
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--muted) / 0.15)",
                  padding: "20px 18px 22px",
                  boxShadow: "0 12px 40px hsl(var(--foreground) / 0.08)",
                }}
              >
                <div
                  style={{
                    fontFamily: fontApp,
                    fontSize: "0.55rem",
                    letterSpacing: "0.14em",
                    fontWeight: 800,
                    color: "hsl(var(--muted-foreground))",
                    textTransform: "uppercase",
                    marginBottom: 12,
                  }}
                >
                  Your message
                </div>
                <div
                  style={{
                    borderRadius: 14,
                    padding: "16px 16px 18px",
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    fontFamily: fontApp,
                    fontSize: "0.84rem",
                    lineHeight: 1.65,
                    color: "hsl(var(--foreground) / 0.92)",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {`Hi ${p.prospectName || "there"},\n\n${assembled.bridge}\n\n${assembled.reason}\n\n${assembled.next}\n\nThanks,`}
                </div>
              </div>

              <div
                style={{
                  borderRadius: 14,
                  border: `1px solid hsl(var(--hatch-flow-accent) / 0.35)`,
                  background: "hsl(var(--hatch-flow-accent) / 0.06)",
                  padding: "14px 16px",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    fontFamily: fontApp,
                    fontWeight: 900,
                    fontSize: "1.05rem",
                    color: "hsl(var(--foreground))",
                    marginBottom: 4,
                  }}
                >
                  {verdictLabel(correctCount)}
                </div>
                <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
                  {correctCount}/3 parts on track for a strong follow-up
                </div>
              </div>

              <p
                style={{
                  margin: 0,
                  fontFamily: fontApp,
                  fontSize: "0.72rem",
                  color: "hsl(var(--muted-foreground))",
                  textAlign: "center",
                }}
              >
                Use <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to move on.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
