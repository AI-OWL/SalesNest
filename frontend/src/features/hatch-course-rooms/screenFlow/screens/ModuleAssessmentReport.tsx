"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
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

const coachMarkdownComponents: Partial<Components> = {
  h1: ({ children }) => (
    <h2 className="mb-3 mt-8 text-[1.125rem] font-semibold tracking-tight text-[color:var(--t1)] first:mt-0">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 className="mb-3 mt-8 text-[1.125rem] font-semibold tracking-tight text-[color:var(--t1)] first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-6 text-[1rem] font-semibold tracking-tight text-[color:var(--t1)] first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-4 text-[15px] leading-[1.75] text-[color:var(--t1)] last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-4 list-disc space-y-2.5 pl-6 text-[15px] leading-[1.75] text-[color:var(--t1)] marker:text-[color:var(--t3)] last:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-4 list-decimal space-y-2.5 pl-6 text-[15px] leading-[1.75] text-[color:var(--t1)] marker:font-medium marker:text-[color:var(--t3)] last:mb-0">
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
    <em className="italic text-[color:var(--t1)]">{children}</em>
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
    <blockquote className="mb-4 border-l-2 border-[color:var(--line2)] pl-4 text-[15px] leading-[1.75] text-[color:var(--t2)] last:mb-0">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-6 border-0 border-t border-[color:var(--line2)]" />,
  code: ({ children, className }) => {
    const isBlock = Boolean(className?.includes("language-"));
    if (isBlock) {
      return (
        <code className="block overflow-x-auto rounded-xl bg-[color:var(--s2)] px-4 py-3 text-[13px] leading-relaxed text-[color:var(--t1)]">
          {children}
        </code>
      );
    }
    return (
      <code className="rounded-md bg-[color:var(--s2)] px-1.5 py-0.5 text-[13px] text-[color:var(--t1)]">
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="mb-4 overflow-x-auto last:mb-0">{children}</pre>
  ),
};

/** Normalize common mentor text into markdown-friendly structure. */
function normalizeCoachMarkdown(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/([^\n])\n(#{1,3}\s)/g, "$1\n\n$2")
    .replace(/(#{1,3}\s[^\n]+)\n(?!\n)/g, "$1\n\n")
    .trim();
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
      <div className="coach-md max-w-none">
        <ReactMarkdown components={coachMarkdownComponents}>{trimmed}</ReactMarkdown>
      </div>
    );
  }

  // Plain text: paragraphs on blank lines; single newlines become soft breaks
  const chunks = trimmed.split(/\n{2,}/).filter(Boolean);
  return (
    <div className="max-w-none space-y-4">
      {chunks.map((chunk, idx) => (
        <p key={idx} className="text-[15px] leading-[1.75] text-[color:var(--t1)]">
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
  passingScore?: number;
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
  passingScore,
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

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]"
      style={{ fontFamily: fontApp }}
    >
      {/* Messages — take remaining height; never sit under composer */}
      <div
        ref={chatScrollRef}
        className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-[56rem] flex-col gap-7 px-4 pb-4 pt-10 sm:px-6">
          <div className="flex flex-col items-center gap-1.5">
            <p className="text-[13px] font-medium text-[color:var(--t3)]">
              Hatch Mentor
              {typeof passingScore === "number" ? (
                <span> · pass {Math.round(passingScore)}</span>
              ) : null}
            </p>
            <p className="text-[12px] text-[color:var(--t3)]/80">Debrief · {moduleTitle}</p>
          </div>

          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={cn(
                  "flex w-full",
                  msg.role === "you" ? "justify-end" : "justify-start",
                )}
              >
                {msg.role === "coach" ? (
                  <div className="min-w-0 max-w-[min(100%,42rem)] text-[color:var(--t1)]">
                    <CoachBody text={msg.text} />
                  </div>
                ) : (
                  <div className="min-w-0 max-w-[min(85%,34rem)] rounded-[1.35rem] bg-[color:var(--s3)] px-4 py-3 text-[color:var(--t1)] sm:px-5 sm:py-3.5">
                    <p className="whitespace-pre-wrap text-[15px] leading-[1.65]">{msg.text}</p>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {typing ? (
            <div className="flex items-center gap-1.5 py-1">
              <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t3)] [animation-delay:0ms]" />
              <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t3)] [animation-delay:150ms]" />
              <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t3)] [animation-delay:300ms]" />
            </div>
          ) : null}
        </div>
      </div>

      {/* Composer in normal flow — sits above ActionBar via bottom padding */}
      <div
        className="shrink-0 bg-[color:var(--bg)] px-3 pt-2 sm:px-4"
        style={{
          paddingBottom: "calc(4.5rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="mx-auto flex w-full max-w-[56rem] flex-col gap-3">
          {chatError ? (
            <p className="text-center text-xs text-destructive">{chatError}</p>
          ) : null}

          <div className="flex flex-wrap justify-center gap-2">
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={footerDisabled || readOnly}
                onClick={() => !readOnly && onSend(q)}
                className={cn(
                  "rounded-full border border-[color:var(--line2)] bg-transparent px-3.5 py-2",
                  "text-[13px] text-[color:var(--t2)] transition-colors",
                  "hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]",
                  "disabled:opacity-40",
                )}
              >
                {q}
              </button>
            ))}
          </div>

          <div
            className={cn(
              "flex items-center gap-2 rounded-full",
              "bg-[color:var(--s2)] py-2.5 pl-5 pr-2",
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
              placeholder="Ask anything"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] disabled:cursor-not-allowed"
            />
            <button
              type="button"
              disabled={!canSend}
              onClick={() => onSend(inputVal)}
              className={cn(
                "inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
                canSend
                  ? "bg-[color:var(--t1)] text-[color:var(--bg)] hover:opacity-90"
                  : "bg-[color:var(--s3)] text-[color:var(--t3)]",
              )}
              aria-label="Send message"
            >
              <ArrowUp className="size-4" strokeWidth={2.5} aria-hidden />
            </button>
          </div>

          <p className="pb-1 text-center text-[11px] text-[color:var(--t3)]">
            Hatch Mentor can make mistakes. Check important coaching tips.
          </p>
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
  const passingScore =
    typeof screen.payload.passingScore === "number" && !Number.isNaN(screen.payload.passingScore)
      ? screen.payload.passingScore
      : undefined;

  const [phase, setPhase] = useState<"loading_open" | "ready" | "error">("loading_open");
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [inputVal, setInputVal] = useState("");
  const [mentorTyping, setMentorTyping] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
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
    const res = await moduleAssessmentMentorChat(moduleId, sessionId, "");
    if (signal?.cancelled) return;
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
    passingScore,
    inputVal,
    onInputChange: setInputVal,
    onSend: (t: string) => void sendMessage(t),
    quickQuestions,
    inputRef,
    chatScrollRef,
  };

  if (preview) {
    const sample = `## Rapport & listening\nYou kept the tone open and asked clarifying questions.\n\n## What went well\n**You showed intent to connect** — strong opener.\n\n## Top improvement\nGet concrete signals from the buyer before pitching.`;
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
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 bg-[color:var(--bg)] px-4 text-center"
        style={{ fontFamily: fontApp }}
      >
        <p className="text-sm text-[color:var(--t2)]">
          {!sessionId ? "No assessment session found." : "Could not resolve module for mentor debrief."}
        </p>
        <Button
          type="button"
          className="rounded-full bg-[color:var(--blue)] px-5 font-semibold text-white hover:bg-[color:var(--blue-h)]"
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
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-[color:var(--bg)] px-4 text-center"
        style={{ fontFamily: fontApp }}
      >
        <p className="text-sm text-destructive">{chatError ?? "Something went wrong."}</p>
        <Button
          type="button"
          variant="outline"
          className="gap-2 rounded-full"
          onClick={() => void loadOpener()}
        >
          <RefreshCw className="size-4" aria-hidden />
          Try again
        </Button>
        <Button type="button" variant="ghost" onClick={() => finish()}>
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
