"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import { moduleAssessmentMentorChat } from "@/features/hatch-learning/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ModuleAssessmentReportScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

function ReportAmbientBg() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse 90% 60% at 50% 110%, hsl(var(--hatch-flow-accent) / 0.06) 0%, transparent 50%),
          radial-gradient(ellipse 70% 50% at 50% -10%, hsl(var(--hatch-flow-accent) / 0.04) 0%, transparent 45%),
          hsl(var(--background))
        `,
      }}
    />
  );
}

export interface ModuleAssessmentReportProps {
  screen: ModuleAssessmentReportScreen;
  onComplete: () => void;
  sessionIdFromFlow?: string | null;
  /** Hatch module UUID — required for mentor API when URL is not under /hatch/learn/modules/... */
  moduleId?: string;
}

type ChatMsg = { role: "coach" | "you"; text: string };

const coachMarkdownComponents: Partial<Components> = {
  h2: ({ children }) => (
    <h2 className="mb-2 mt-7 scroll-mt-4 border-b border-border/40 pb-2 text-left text-[11px] font-black uppercase tracking-[0.16em] text-[var(--sn-red)] first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1.5 mt-4 text-sm font-bold tracking-tight text-foreground">{children}</h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 text-[13px] leading-relaxed text-foreground/90 last:mb-0">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 space-y-2.5 border-l-2 border-[var(--sn-red)]/35 py-0.5 pl-4 last:mb-0">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-foreground/90 marker:font-semibold marker:text-[var(--sn-red)] last:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="text-[13px] leading-relaxed text-foreground/90 [&>p]:mb-1 [&>p]:last:mb-0">{children}</li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  a: ({ children, href }) => (
    <a href={href} className="font-medium text-primary underline-offset-2 hover:underline">
      {children}
    </a>
  ),
};

/** Coach replies use Markdown; older plain text still reads in spaced paragraphs. */
function CoachMessageBody({ text }: { text: string }) {
  const trimmed = text.trim();
  const looksLikeMarkdown =
    trimmed.includes("##") || /^#|\*\*|^\s*[-*]\s/m.test(trimmed);

  if (looksLikeMarkdown) {
    return (
      <div className="coach-debrief-md max-w-none">
        <ReactMarkdown components={coachMarkdownComponents}>{trimmed}</ReactMarkdown>
      </div>
    );
  }

  const chunks = trimmed.split(/\n{2,}/).filter(Boolean);
  return (
    <div className="space-y-3">
      {chunks.map((chunk, idx) => (
        <p key={idx} className="text-[13px] leading-relaxed text-foreground/90">
          {chunk}
        </p>
      ))}
    </div>
  );
}

function ModuleAssessmentReportInner({
  screen,
  onComplete,
  sessionIdFromFlow,
  moduleId: moduleIdProp,
}: ModuleAssessmentReportProps) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const fromFlow =
    typeof sessionIdFromFlow === "string" && sessionIdFromFlow.trim().length > 0
      ? sessionIdFromFlow.trim()
      : "";
  const sessionId = fromFlow || searchParams.get("session_id")?.trim() || "";

  const moduleTitle = screen.payload.moduleTitle?.trim() || "Module";

  const moduleId = useMemo(() => {
    const fromProp = moduleIdProp?.trim();
    if (fromProp) return fromProp;
    const m = pathname.match(/\/hatch\/learn\/modules\/([^/]+)/);
    return m?.[1] ?? "";
  }, [moduleIdProp, pathname]);

  const [phase, setPhase] = useState<"loading_open" | "ready" | "error">("loading_open");
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [inputVal, setInputVal] = useState("");
  const [mentorTyping, setMentorTyping] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const finish = useCallback(() => {
    const base = pathname.split("?")[0] || pathname;
    router.replace(base);
    onComplete();
  }, [router, pathname, onComplete]);

  const loadOpener = useCallback(async () => {
    if (!sessionId || !moduleId) return;
    setPhase("loading_open");
    setChatError(null);
    const res = await moduleAssessmentMentorChat(moduleId, sessionId, "");
    if (res.error || !res.data?.answer) {
      setChatError(res.error ?? "Mentor is unavailable right now.");
      setPhase("error");
      return;
    }
    setChatMessages([{ role: "coach", text: res.data.answer }]);
    setPhase("ready");
  }, [sessionId, moduleId]);

  useEffect(() => {
    if (!sessionId || !moduleId) return;
    void loadOpener();
  }, [sessionId, moduleId, loadOpener]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatMessages, mentorTyping]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !sessionId || !moduleId) return;
    if (mentorTyping) return;
    setInputVal("");
    setChatError(null);
    setChatMessages((prev) => [...prev, { role: "you", text: trimmed }]);
    setMentorTyping(true);
    try {
      const res = await moduleAssessmentMentorChat(moduleId, sessionId, trimmed);
      const answer = res.data?.answer;
      if (res.error || !answer) {
        setChatError(res.error ?? "Mentor is unavailable right now.");
      } else {
        setChatMessages((prev) => [...prev, { role: "coach", text: answer }]);
      }
    } catch {
      setChatError("Mentor is unavailable right now.");
    } finally {
      setMentorTyping(false);
    }
  };

  const quickQuestions = [
    "What was my strongest moment?",
    "What should I fix first next time?",
    "How did I handle objections?",
  ];

  if (!sessionId) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        style={{ fontFamily: fontApp }}
      >
        <ReportAmbientBg />
        <div className="relative z-10 mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center sm:px-6">
          <p className="text-sm text-muted-foreground">No assessment session found.</p>
          <Button type="button" variant="outline" className="mt-8" onClick={() => finish()}>
            Continue anyway →
          </Button>
        </div>
      </motion.div>
    );
  }

  if (!moduleId) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        style={{ fontFamily: fontApp }}
      >
        <ReportAmbientBg />
        <div className="relative z-10 mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center sm:px-6">
          <p className="text-sm text-muted-foreground">Could not resolve module for mentor debrief.</p>
          <Button type="button" variant="outline" className="mt-8" onClick={() => finish()}>
            Continue →
          </Button>
        </div>
      </motion.div>
    );
  }

  if (phase === "loading_open") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        style={{ fontFamily: fontApp }}
      >
        <ReportAmbientBg />
        <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-4 py-12 text-center sm:px-6">
          <span className="inline-flex items-center rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[var(--sn-red)]">
            AI mentor debrief
          </span>
          <h1 className="mt-4 text-xl font-black tracking-tight text-foreground sm:text-2xl">{moduleTitle}</h1>
          <div className="mt-10 flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-border/60 bg-card/90 p-8 shadow-sm backdrop-blur-sm">
            <Loader2 className="h-10 w-10 animate-spin text-[var(--sn-red)]" />
            <p className="text-sm font-semibold text-foreground">Your coach is reviewing this call…</p>
            <p className="text-xs text-muted-foreground">Grounded in your live transcript.</p>
          </div>
        </div>
      </motion.div>
    );
  }

  if (phase === "error" && chatMessages.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        style={{ fontFamily: fontApp }}
      >
        <ReportAmbientBg />
        <div className="relative z-10 mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center sm:px-6">
          <p className="text-sm text-destructive">{chatError ?? "Something went wrong."}</p>
          <Button type="button" variant="outline" className="mt-6" onClick={() => void loadOpener()}>
            Try again
          </Button>
          <Button type="button" variant="ghost" className="mt-3" onClick={() => finish()}>
            Skip debrief →
          </Button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ fontFamily: fontApp }}
    >
      <ReportAmbientBg />
      <div className="relative z-10 mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-4 shrink-0 text-center sm:text-left">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[var(--sn-red)]">
            <Sparkles className="h-3 w-3" aria-hidden />
            AI mentor debrief
          </span>
          <h1 className="mt-3 text-xl font-black tracking-tight text-foreground sm:text-2xl">{moduleTitle}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Ask follow-ups about this call — your coach uses the transcript and scenario context.
          </p>
        </div>

        <div
          ref={chatScrollRef}
          className="sn-scrollbar-none mb-4 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1"
        >
          {chatMessages.map((msg, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "rounded-2xl border shadow-sm",
                msg.role === "coach"
                  ? "w-full border-[var(--sn-red-border)]/45 bg-gradient-to-b from-card/95 to-[var(--sn-red-soft)]/25 px-4 py-4 sm:px-6 sm:py-5"
                  : "ml-auto max-w-[92%] border-border/60 bg-muted/55 px-4 py-3 text-sm leading-relaxed text-foreground",
              )}
            >
              {msg.role === "coach" ? (
                <CoachMessageBody text={msg.text} />
              ) : (
                <p className="whitespace-pre-wrap">{msg.text}</p>
              )}
            </motion.div>
          ))}
          {mentorTyping && (
            <div className="flex gap-1 rounded-xl border border-border/50 bg-muted/30 px-4 py-3 w-24">
              <span className="animate-bounce text-muted-foreground">.</span>
              <span className="animate-bounce text-muted-foreground [animation-delay:0.2s]">.</span>
              <span className="animate-bounce text-muted-foreground [animation-delay:0.4s]">.</span>
            </div>
          )}
        </div>

        {chatError ? <p className="mb-2 text-center text-xs text-destructive sm:text-left">{chatError}</p> : null}

        <div className="mb-3 flex flex-wrap gap-2">
          {quickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={mentorTyping || phase !== "ready"}
              onClick={() => void sendMessage(q)}
              className="rounded-full border border-border/60 bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="mb-4 flex gap-2 rounded-xl border border-border/60 bg-card/80 p-2 backdrop-blur-sm">
          <Input
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void sendMessage(inputVal)}
            placeholder="Ask the mentor about this call…"
            disabled={mentorTyping || phase !== "ready"}
            className="border-0 bg-transparent shadow-none focus-visible:ring-0"
          />
          <Button
            type="button"
            size="sm"
            disabled={mentorTyping || phase !== "ready" || !inputVal.trim()}
            className="shrink-0 bg-[var(--sn-red)] font-bold text-white hover:bg-[var(--sn-red-hover)]"
            onClick={() => void sendMessage(inputVal)}
          >
            Send
          </Button>
        </div>

        <Button
          type="button"
          size="lg"
          className="h-12 w-full shrink-0 rounded-2xl bg-[var(--sn-red)] text-base font-black tracking-wide text-white shadow-[0_12px_32px_-10px_rgba(45,212,191,0.5)] hover:bg-[var(--sn-red-hover)]"
          onClick={() => finish()}
        >
          Continue to complete module →
        </Button>
      </div>
    </motion.div>
  );
}

export function ModuleAssessmentReport(props: ModuleAssessmentReportProps) {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-[40vh] flex-1 items-center justify-center bg-background"
          style={{ fontFamily: fontApp }}
        >
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ModuleAssessmentReportInner {...props} />
    </Suspense>
  );
}
