"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUp, RefreshCw } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import { moduleAssessmentMentorChat } from "@/features/hatch-learning/api";
import { resolveHatchModuleId } from "@/lib/hatch/resolveHatchModuleId";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getModuleAssessmentSessionId } from "../../progressStorage";
import type { ModuleAssessmentReportScreen } from "../screenFlowTypes";
import { hrefWithoutAssessmentQuery } from "../clearAssessmentQueryParams";
import { SectionTypePill } from "../sectionTypeLabel";

const fontApp = "var(--font-app)";

export interface ModuleAssessmentReportProps {
  screen: ModuleAssessmentReportScreen;
  onComplete: () => void;
  sessionIdFromFlow?: string | null;
  moduleId?: string;
  preview?: boolean;
}

type ChatMsg = { id: string; role: "coach" | "you"; text: string };

/** Split long ##-section coach openers into separate chat bubbles. */
function splitCoachSections(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (!/^##\s/m.test(trimmed)) return [trimmed];
  const parts = trimmed
    .split(/(?=^##\s)/m)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [trimmed];
}

function withoutHyphens(text: string): string {
  return text
    .replace(/[—–−]/g, " ")
    .replace(/(\w)-(\w)/g, "$1 $2")
    .replace(/ {2,}/g, " ")
    .trim();
}

function headingLabel(children: ReactNode): string {
  if (typeof children === "string") return withoutHyphens(children);
  if (Array.isArray(children)) {
    return withoutHyphens(children.map((c) => (typeof c === "string" ? c : "")).join(""));
  }
  return "";
}

const coachMarkdownComponents: Partial<Components> = {
  h1: ({ children }) => {
    const label = headingLabel(children).trim();
    return (
      <div className="mb-3 mt-1 first:mt-0">
        {label ? <SectionTypePill label={label} /> : null}
      </div>
    );
  },
  h2: ({ children }) => {
    const label = headingLabel(children).trim();
    return (
      <div className="mb-3 mt-1 first:mt-0">
        {label ? <SectionTypePill label={label} /> : null}
      </div>
    );
  },
  h3: ({ children }) => (
    <h3 className="mb-2 mt-5 text-[0.95rem] font-semibold tracking-tight text-[color:var(--t1)] first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 text-sn-base leading-[1.7] text-[color:var(--t1)] last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-2 pl-5 text-sn-base leading-[1.7] text-[color:var(--t1)] marker:text-[color:var(--blue)] last:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-2 pl-5 text-sn-base leading-[1.7] text-[color:var(--t1)] marker:font-medium marker:text-[color:var(--blue)] last:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="pl-0.5 [&>p]:mb-1 [&>p]:last:mb-0 [&>ul]:mt-2 [&>ol]:mt-2">
      {children}
    </li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-[color:var(--t1)]">{children}</strong>
  ),
  em: ({ children }) => (
    <em className="italic text-[color:var(--t2)]">{children}</em>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      className="font-medium text-[color:var(--blue)] underline decoration-[color:color-mix(in_oklab,var(--blue)_40%,transparent)] underline-offset-[3px] hover:decoration-[color:var(--blue)]"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3 rounded-r-xl border-l-2 border-[color:var(--blue)] bg-[color:var(--bt)]/40 py-2 pl-4 pr-3 text-sn-base leading-[1.7] text-[color:var(--t2)] last:mb-0">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-5 border-0 border-t border-[color:var(--line2)]" />,
  code: ({ children, className }) => {
    const isBlock = Boolean(className?.includes("language-"));
    if (isBlock) {
      return (
        <code className="block overflow-x-auto rounded-xl bg-[color:var(--s2)] px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
          {children}
        </code>
      );
    }
    return (
      <code className="rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-sn-sm text-[color:var(--t1)]">
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="mb-3 overflow-x-auto last:mb-0">{children}</pre>
  ),
};

/** Normalize common mentor text into markdown-friendly structure. */
function normalizeCoachMarkdown(text: string): string {
  return withoutHyphens(
    text
      .replace(/\r\n/g, "\n")
      .replace(/([^\n])\n(#{1,3}\s)/g, "$1\n\n$2")
      .replace(/(#{1,3}\s[^\n]+)\n(?!\n)/g, "$1\n\n"),
  );
}

function CoachBody({ text }: { text: string }) {
  const trimmed = normalizeCoachMarkdown(text);
  const looksLikeMarkdown =
    /#{1,3}\s/.test(trimmed) ||
    /\*\*[^*]+\*\*/.test(trimmed) ||
    /^\s*[-*]\s/m.test(trimmed) ||
    /^\s*\d+\.\s/m.test(trimmed);

  if (looksLikeMarkdown) {
    return (
      <div className="coach-md max-w-none hyphens-none">
        <ReactMarkdown components={coachMarkdownComponents}>{trimmed}</ReactMarkdown>
      </div>
    );
  }

  // Plain text: paragraphs on blank lines; single newlines become soft breaks
  const chunks = trimmed.split(/\n{2,}/).filter(Boolean);
  return (
    <div className="max-w-none space-y-4 hyphens-none">
      {chunks.map((chunk, idx) => (
        <p key={idx} className="text-sn-base leading-[1.75] text-[color:var(--t1)]">
          {chunk.split("\n").map((line, lineIdx, arr) => (
            <span key={lineIdx}>
              {line}
              {lineIdx < arr.length - 1 ? <br /> : null}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

type ChatChromeProps = {
  moduleTitle: string;
  callScore?: number | null;
  messages: ChatMsg[];
  typing?: boolean;
  chatError?: string | null;
  inputVal: string;
  onInputChange: (v: string) => void;
  onSend: (text: string) => void;
  quickQuestions: string[];
  footerDisabled?: boolean;
  readOnly?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  chatScrollRef?: RefObject<HTMLDivElement>;
};

function ChatChrome({
  moduleTitle,
  callScore = null,
  messages,
  typing,
  chatError,
  inputVal,
  onInputChange,
  onSend,
  quickQuestions,
  footerDisabled,
  readOnly,
  inputRef,
  chatScrollRef,
}: ChatChromeProps) {
  const canSend = !footerDisabled && !readOnly && Boolean(inputVal.trim());
  const waitingOnOpener = Boolean(typing && messages.length === 0);

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] hyphens-none"
      style={{ fontFamily: fontApp }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 50% at 50% -8%, color-mix(in oklab, var(--blue) 10%, transparent), transparent 55%), radial-gradient(ellipse 70% 40% at 50% 100%, color-mix(in oklab, var(--blue) 6%, transparent), transparent 50%)",
        }}
      />

      <header className="relative z-[1] shrink-0 px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex w-full max-w-[40rem] items-center gap-3">
          <div className="min-w-0 flex-1 text-left">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
              Mentor debrief
            </p>
            <p className="truncate text-sn-base font-semibold text-[color:var(--t1)]">
              {moduleTitle}
            </p>
          </div>
          {typeof callScore === "number" ? (
            <div
              className={cn(
                "shrink-0 rounded-2xl px-3 py-1.5 text-right",
                callScore >= 70
                  ? "bg-[color:color-mix(in_oklab,var(--g)_16%,var(--s2))]"
                  : callScore >= 50
                    ? "bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s2))]"
                    : "bg-[color:color-mix(in_oklab,var(--r)_14%,var(--s2))]",
              )}
            >
              <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                Call score
              </p>
              <p
                className={cn(
                  "text-[1.35rem] font-semibold tabular-nums leading-none",
                  callScore >= 70
                    ? "text-[color:color-mix(in_oklab,var(--g)_70%,#16352c)]"
                    : callScore >= 50
                      ? "text-[color:var(--a)]"
                      : "text-[color:var(--r)]",
                )}
              >
                {Math.round(callScore)}
              </p>
            </div>
          ) : null}
        </div>
      </header>

      <div
        ref={chatScrollRef}
        className="sn-scrollbar-none relative z-[1] min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-4 px-4 pb-5 pt-6 sm:px-6">
          {waitingOnOpener ? (
            <div className="px-0.5 py-2">
              <div className="mb-4 h-2.5 w-28 animate-pulse rounded-full bg-[color:var(--s3)]" />
              <div className="space-y-2.5">
                <div className="h-3 w-full animate-pulse rounded-full bg-[color:var(--s3)]" />
                <div className="h-3 w-[92%] animate-pulse rounded-full bg-[color:var(--s3)]" />
                <div className="h-3 w-[74%] animate-pulse rounded-full bg-[color:var(--s3)]" />
              </div>
              <p className="mt-4 text-sn-sm text-[color:var(--t3)]">
                Listening to your call and writing notes…
              </p>
            </div>
          ) : null}

          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  "flex w-full",
                  msg.role === "you" ? "justify-end" : "justify-start",
                )}
              >
                {msg.role === "coach" ? (
                  <div className="min-w-0 max-w-full">
                    <CoachBody text={msg.text} />
                  </div>
                ) : (
                  <div className="min-w-0 max-w-[min(88%,32rem)] rounded-2xl rounded-tr-md bg-[color:var(--blue)] px-4 py-3 text-white sm:px-5">
                    <p className="whitespace-pre-wrap text-sn-base leading-[1.6]">{msg.text}</p>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {typing && messages.length > 0 ? (
            <div className="flex items-center gap-2.5">
              <span className="flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2">
                <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--blue)] [animation-delay:0ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--blue)] [animation-delay:150ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--blue)] [animation-delay:300ms]" />
              </span>
              <span className="text-sn-xs text-[color:var(--t3)]">Mentor is writing…</span>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="relative z-[1] shrink-0 bg-[color:color-mix(in_oklab,var(--bg)_96%,transparent)] px-3 pt-2 backdrop-blur-md sm:px-4"
        style={{
          paddingBottom: "calc(4.75rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-2.5">
          {chatError ? (
            <p className="rounded-xl bg-[color:color-mix(in_oklab,hsl(var(--destructive))_10%,transparent)] px-3 py-2 text-center text-xs text-destructive">
              {chatError}
            </p>
          ) : null}

          {quickQuestions.length > 0 ? (
            <div className="flex flex-wrap justify-center gap-2">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={footerDisabled || readOnly}
                  onClick={() => !readOnly && onSend(q)}
                  className={cn(
                    "rounded-full bg-[color:var(--s2)] px-3.5 py-1.5",
                    "text-sn-xs font-medium text-[color:var(--t2)] transition-colors",
                    "hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]",
                    "disabled:opacity-40",
                  )}
                >
                  {q}
                </button>
              ))}
            </div>
          ) : null}

          <div
            className={cn(
              "flex items-center gap-2 rounded-2xl",
              "bg-[color:var(--s2)] py-2 pl-4 pr-2",
              "ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--line2)_70%,transparent)]",
              "focus-within:ring-[color:var(--bb)]",
            )}
          >
            <input
              ref={inputRef}
              type="text"
              value={readOnly ? "" : inputVal}
              readOnly={readOnly}
              disabled={footerDisabled}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !readOnly) onSend(inputVal);
              }}
              placeholder={waitingOnOpener ? "Debrief loading…" : "Ask about a moment from the call"}
              className="min-w-0 flex-1 bg-transparent text-sn-base text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] disabled:cursor-not-allowed"
            />
            <button
              type="button"
              disabled={!canSend}
              onClick={() => onSend(inputVal)}
              className={cn(
                "inline-flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
                canSend
                  ? "bg-[color:var(--blue)] text-white hover:opacity-90"
                  : "bg-[color:var(--s3)] text-[color:var(--t3)]",
              )}
              aria-label="Send message"
            >
              <ArrowUp className="size-4" strokeWidth={2.5} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ModuleAssessmentReportInner({
  screen,
  onComplete,
  sessionIdFromFlow,
  moduleId: moduleIdProp,
  preview = false,
}: ModuleAssessmentReportProps) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const moduleId = useMemo(
    () =>
      resolveHatchModuleId({
        moduleIdProp,
        pathname,
        searchParams,
      }),
    [moduleIdProp, pathname, searchParams],
  );

  const fromFlow =
    typeof sessionIdFromFlow === "string" && sessionIdFromFlow.trim().length > 0
      ? sessionIdFromFlow.trim()
      : "";
  const fromUrl = searchParams.get("session_id")?.trim() || "";
  const [fromStorage, setFromStorage] = useState("");
  const [storageChecked, setStorageChecked] = useState(false);
  useEffect(() => {
    if (!moduleId) {
      setFromStorage("");
      setStorageChecked(true);
      return;
    }
    setFromStorage(getModuleAssessmentSessionId(moduleId)?.trim() || "");
    setStorageChecked(true);
  }, [moduleId, sessionIdFromFlow]);
  const sessionId = fromFlow || fromUrl || fromStorage;

  const moduleTitle = screen.payload.moduleTitle?.trim() || "Module";

  const [phase, setPhase] = useState<"loading_open" | "ready" | "error">("loading_open");
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [inputVal, setInputVal] = useState("");
  const [mentorTyping, setMentorTyping] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [callScore, setCallScore] = useState<number | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const msgIdRef = useRef(0);

  const nextId = () => {
    msgIdRef.current += 1;
    return `m-${msgIdRef.current}`;
  };

  const finish = useCallback(() => {
    const stripped = hrefWithoutAssessmentQuery(pathname, searchParams);
    if (stripped) router.replace(stripped);
    onComplete();
  }, [router, pathname, searchParams, onComplete]);

  const loadOpener = useCallback(async (signal?: { cancelled: boolean }) => {
    if (!sessionId || !moduleId) return;
    setPhase("loading_open");
    setChatMessages([]);
    setChatError(null);
    setCallScore(null);
    const res = await moduleAssessmentMentorChat(moduleId, sessionId, "");
    if (signal?.cancelled) return;
    const scored = res.data?.overall_score;
    if (typeof scored === "number" && Number.isFinite(scored)) {
      setCallScore(Math.round(scored));
    }
    if (res.error || !res.data?.answer) {
      setChatError(res.error ?? "Mentor is unavailable right now.");
      setPhase("error");
      return;
    }
    const sections = splitCoachSections(res.data.answer);
    for (let i = 0; i < sections.length; i += 1) {
      if (signal?.cancelled) return;
      const text = sections[i];
      if (i > 0) {
        await new Promise((resolve) => {
          window.setTimeout(resolve, 420);
        });
        if (signal?.cancelled) return;
      }
      setChatMessages((prev) => [...prev, { id: nextId(), role: "coach", text }]);
    }
    if (signal?.cancelled) return;
    setPhase("ready");
  }, [sessionId, moduleId]);

  useEffect(() => {
    if (!sessionId || !moduleId) return;
    const signal = { cancelled: false };
    void loadOpener(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [sessionId, moduleId, loadOpener]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatMessages, mentorTyping]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !sessionId || !moduleId || mentorTyping) return;
    setInputVal("");
    setChatError(null);
    setChatMessages((prev) => [...prev, { id: nextId(), role: "you", text: trimmed }]);
    setMentorTyping(true);
    try {
      const res = await moduleAssessmentMentorChat(moduleId, sessionId, trimmed);
      const answer = res.data?.answer;
      const scored = res.data?.overall_score;
      if (typeof scored === "number" && Number.isFinite(scored)) {
        setCallScore(Math.round(scored));
      }
      if (res.error || !answer) {
        setChatError(res.error ?? "Mentor is unavailable right now.");
      } else {
        setChatMessages((prev) => [...prev, { id: nextId(), role: "coach", text: answer }]);
      }
    } catch {
      setChatError("Mentor is unavailable right now.");
    } finally {
      setMentorTyping(false);
      inputRef.current?.focus();
    }
  };

  const quickQuestions = [
    "What was my strongest moment?",
    "What should I fix first next time?",
    "How did I handle objections?",
  ];

  const canChat = phase === "ready" && !mentorTyping;

  const chromeProps = {
    moduleTitle,
    callScore,
    inputVal,
    onInputChange: setInputVal,
    onSend: (t: string) => void sendMessage(t),
    quickQuestions,
    inputRef,
    chatScrollRef,
  };

  if (preview) {
    const sample = `## Rapport and listening\nYou kept the tone open and asked clarifying questions.\n\n## What went well\n**You showed intent to connect.** Strong opener.\n\n## Top improvement\nGet concrete signals from the buyer before pitching.`;
    const previewMsgs: ChatMsg[] = splitCoachSections(sample).map((text, i) => ({
      id: `preview-${i}`,
      role: "coach",
      text,
    }));
    return (
      <ChatChrome
        {...chromeProps}
        messages={previewMsgs}
        readOnly
        chatError={null}
      />
    );
  }

  if (!sessionId && !storageChecked) {
    return (
      <ChatChrome
        {...chromeProps}
        messages={[]}
        typing
        footerDisabled
        chatError={null}
      />
    );
  }

  if (!sessionId || !moduleId) {
    return (
      <div
        className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-hidden bg-[color:var(--bg)] px-6 text-center"
        style={{ fontFamily: fontApp }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 50% 40%, color-mix(in oklab, var(--blue) 10%, transparent), transparent 65%)",
          }}
        />
        <p className="relative max-w-sm text-sn-base leading-relaxed text-[color:var(--t2)]">
          {!sessionId
            ? "No call session is attached to this debrief yet."
            : "Could not resolve this module for mentor debrief."}
        </p>
        <Button
          type="button"
          className="relative rounded-full bg-[color:var(--blue)] px-5 font-semibold text-white hover:bg-[color:var(--blue-h)]"
          onClick={() => finish()}
        >
          Continue
        </Button>
      </div>
    );
  }

  if (phase === "loading_open") {
    return (
      <ChatChrome
        {...chromeProps}
        messages={chatMessages}
        typing
        footerDisabled
        chatError={null}
      />
    );
  }

  if (phase === "error" && chatMessages.length === 0) {
    return (
      <div
        className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden bg-[color:var(--bg)] px-6 text-center"
        style={{ fontFamily: fontApp }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 50% 40%, color-mix(in oklab, var(--blue) 8%, transparent), transparent 65%)",
          }}
        />
        <p className="relative max-w-sm text-sn-base leading-relaxed text-[color:var(--t1)]">
          {chatError ?? "The debrief didn’t load."}
        </p>
        <Button
          type="button"
          variant="outline"
          className="relative gap-2 rounded-full"
          onClick={() => void loadOpener()}
        >
          <RefreshCw className="size-4" aria-hidden />
          Try again
        </Button>
        <Button type="button" variant="ghost" className="relative" onClick={() => finish()}>
          Skip debrief
        </Button>
      </div>
    );
  }

  return (
    <ChatChrome
      {...chromeProps}
      messages={chatMessages}
      typing={mentorTyping}
      chatError={chatError}
      footerDisabled={!canChat}
    />
  );
}

export function ModuleAssessmentDebriefPending({ moduleTitle = "Module" }: { moduleTitle?: string }) {
  return (
    <ChatChrome
      moduleTitle={moduleTitle}
      messages={[]}
      typing
      footerDisabled
      inputVal=""
      onInputChange={() => undefined}
      onSend={() => undefined}
      quickQuestions={[]}
      chatError={null}
    />
  );
}

export function ModuleAssessmentReport(props: ModuleAssessmentReportProps) {
  return (
    <Suspense fallback={<ModuleAssessmentDebriefPending />}>
      <ModuleAssessmentReportInner {...props} />
    </Suspense>
  );
}
