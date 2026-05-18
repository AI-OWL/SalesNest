'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, Loader2, Bot, User, Check } from 'lucide-react';
import { useHatchCourseStore } from '@/store/hatchCourseStore';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  changes?: { action: string; target: string; details: string }[];
  options?: string[];
  allowMultiple?: boolean;
}

interface ClarificationOptionsProps {
  options: string[];
  allowMultiple?: boolean;
  onSelect: (answer: string) => void;
  disabled: boolean;
}

function ClarificationOptions({ options, allowMultiple, onSelect, disabled }: ClarificationOptionsProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const toggleOption = (option: string) => {
    if (disabled) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (allowMultiple) {
        if (next.has(option)) next.delete(option);
        else next.add(option);
      } else {
        if (next.has(option)) next.clear();
        else {
          next.clear();
          next.add(option);
        }
      }
      return next;
    });
  };

  const handleSend = () => {
    if (selected.size === 0 || disabled) return;
    const answer = Array.from(selected).join(', ');
    onSelect(answer);
  };

  const handleOther = () => {
    // Find the chat input textarea and focus it
    const chatInput = document.querySelector<HTMLTextAreaElement>(
      '[data-chat-input]'
    );
    if (chatInput) {
      chatInput.focus();
    }
  };

  return (
    <div className="mt-2.5 space-y-1.5">
      {options.map((option) => {
        const isSelected = selected.has(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => toggleOption(option)}
            disabled={disabled}
            className={`flex w-full items-center gap-2 rounded-2xl border px-4 py-2.5 text-left text-xs transition-all ${
              disabled
                ? 'border-[color:var(--line)]/60 bg-[color:var(--s2)]/40 text-[color:var(--t3)] cursor-not-allowed opacity-60'
                : isSelected
                  ? 'border-[color:var(--bb)] ring-2 ring-[color:var(--blue)]/25 bg-[color:var(--bt)] text-[color:var(--t1)]'
                  : 'border border-[color:var(--line)] bg-[color:var(--s2)]/35 text-[color:var(--t1)] hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]'
            }`}
          >
            {allowMultiple && (
              <span className={`shrink-0 w-3.5 h-3.5 rounded-md border border-[color:var(--line)] flex items-center justify-center ${
                isSelected ? 'border-[color:var(--blue)] bg-[color:var(--blue)]' : ''
              }`}>
                {isSelected && <Check className="w-2.5 h-2.5 text-white" />}
              </span>
            )}
            <span className="flex-1">{option}</span>
          </button>
        );
      })}
      <div className="flex gap-1.5 pt-1">
        <button
          type="button"
          onClick={handleOther}
          disabled={disabled}
          className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/30 px-3 py-1.5 text-xs text-[color:var(--t2)] transition-all hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          Other...
        </button>
        {selected.size > 0 && !disabled && (
          <button
            type="button"
            onClick={handleSend}
            className="flex items-center gap-1 rounded-2xl bg-[color:var(--blue)] px-3 py-1.5 text-xs text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            <Send className="w-3 h-3" />
            Send
          </button>
        )}
      </div>
    </div>
  );
}

interface ModuleAiChatProps {
  courseId: string;
  moduleTitle: string;
  /** Parent already shows “AI assistant” chrome (module editor side panel). */
  embeddedInSidePanel?: boolean;
}

const EXAMPLE_PROMPTS = [
  'Make the intro shorter and punchier',
  'Rewrite the quiz to have 3 questions',
  'Add a reflection block at the end',
];

export function ModuleAiChat({ courseId, moduleTitle, embeddedInSidePanel = false }: ModuleAiChatProps) {
  const {
    editWithAiStream,
    editingWithAi,
    editChanges,
    editStreamPhase,
    editCurrentTool,
    editStreamChanges,
  } = useHatchCourseStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [answeredMsgIds, setAnsweredMsgIds] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  // Allow other UI (e.g. block toolbar) to draft an instruction into the chat input
  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<{ text?: string }>;
      const text = ev.detail?.text;
      if (typeof text === 'string' && text.trim()) {
        setInput(text);
        // focus the chat input
        const chatInput = document.querySelector<HTMLTextAreaElement>('[data-chat-input]');
        chatInput?.focus();
      }
    };
    window.addEventListener('hatch-ai-draft', handler as EventListener);
    return () => window.removeEventListener('hatch-ai-draft', handler as EventListener);
  }, []);

  // Auto-scroll to bottom when messages or streaming state change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, editStreamChanges.length, editStreamPhase]);

  const sendInstruction = async (text: string) => {
    const scopedInstruction = `In module '${moduleTitle}': ${text}`;
    const success = await editWithAiStream(courseId, scopedInstruction);

    const state = useHatchCourseStore.getState();
    const assistantMsg: ChatMessage = {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      content: success
        ? (state.editMessage || 'Changes applied successfully.')
        : 'Something went wrong. Please try again.',
      changes: success && state.editResponseType === 'changes'
        ? (state.editChanges ?? undefined)
        : undefined,
      options: success && state.editResponseType === 'clarification'
        ? (state.editOptions ?? undefined)
        : undefined,
      allowMultiple: success ? state.editAllowMultiple : undefined,
    };
    setMessages((prev) => [...prev, assistantMsg]);
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || editingWithAi) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    await sendInstruction(text);
  };

  const handleOptionSelect = async (msgId: string, answer: string) => {
    setAnsweredMsgIds((prev) => new Set(prev).add(msgId));

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: answer,
    };
    setMessages((prev) => [...prev, userMsg]);

    await sendInstruction(answer);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleExampleClick = (prompt: string) => {
    setInput(prompt);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {!embeddedInSidePanel && (
        <div className="flex shrink-0 items-center gap-2 border-b border-[color:var(--line)] bg-[color:var(--s2)]/40 px-4 py-2.5">
          <Sparkles className="h-3.5 w-3.5 text-[color:var(--blue)]" />
          <h3 className="text-xs font-semibold text-[color:var(--t1)]">Chat</h3>
        </div>
      )}

      {/* Messages — flex-1 + min-h-0 keeps the composer pinned to the bottom */}
      <div
        ref={scrollRef}
        className="sn-scrollbar-none min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
      >
        {messages.length === 0 && (
          <div className="py-2">
            <p className="mb-1 text-sm font-semibold text-[color:var(--t1)]">Ask for a change</p>
            <p className="mb-3 text-xs leading-relaxed text-[color:var(--t2)]">
              Type below or tap a suggestion. Edits apply to this module when you send.
            </p>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Suggestions
            </p>
            <div className="space-y-1.5">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleExampleClick(prompt)}
                  className="w-full rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/35 px-3 py-2.5 text-left text-xs text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]/80"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : ''}`}>
            {msg.role === 'assistant' && (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)]">
                <Bot className="h-3.5 w-3.5 text-[color:var(--blue)]" />
              </div>
            )}
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[color:var(--blue)] text-white shadow-sm'
                  : 'border border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm'
              }`}
            >
              <p>{msg.content}</p>
              {msg.changes && msg.changes.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-[color:var(--line)] pt-2">
                  {msg.changes.map((change, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded font-medium ${
                          change.action === 'add'
                            ? 'bg-success/20 text-success'
                            : change.action === 'remove'
                              ? 'bg-destructive/20 text-destructive'
                              : change.action === 'edit'
                                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                                : 'bg-accent/20 text-accent'
                        }`}
                      >
                        {change.action}
                      </span>
                      <span className="text-[color:var(--t2)]">
                        {change.target}: {change.details}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {msg.options && msg.options.length > 0 && (
                <ClarificationOptions
                  options={msg.options}
                  allowMultiple={msg.allowMultiple}
                  onSelect={(answer) => handleOptionSelect(msg.id, answer)}
                  disabled={editingWithAi || answeredMsgIds.has(msg.id)}
                />
              )}
            </div>
            {msg.role === 'user' && (
              <div className="shrink-0 w-7 h-7 rounded-full bg-[color:var(--s2)] flex items-center justify-center ring-1 ring-[color:var(--line)]">
                <User className="w-3.5 h-3.5 text-[color:var(--t1)]" />
              </div>
            )}
          </div>
        ))}

        {editingWithAi && (
          <div className="flex gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)]">
              <Bot className="h-3.5 w-3.5 text-[color:var(--blue)]" />
            </div>
            <div className="space-y-2 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s3)] px-4 py-3 text-sm text-[color:var(--t1)] shadow-sm">
              {editStreamPhase === 'thinking' && (
                <div className="flex items-center gap-2 text-[color:var(--t2)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Thinking...
                </div>
              )}
              {editStreamPhase === 'executing' && editCurrentTool && (
                <div className="flex items-center gap-2 text-[color:var(--t1)] text-xs">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--blue)]" />
                  Applying {editCurrentTool.name.replace(/_/g, ' ')} ({editCurrentTool.index + 1}/{editCurrentTool.total})
                </div>
              )}
              {editStreamChanges.length > 0 && (
                <div className="space-y-1 border-t border-[color:var(--line)] pt-1.5">
                  {editStreamChanges.map((change, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <Check className="w-3 h-3 shrink-0 text-success mt-0.5" />
                      <span className="text-[color:var(--t2)]">{change.details}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Composer — always visible at bottom of panel */}
      <div className="shrink-0 border-t border-[color:var(--line)] bg-[color:var(--s2)]/50 p-3 sm:p-4">
        <label htmlFor="module-ai-chat-input" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
          Your message
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="module-ai-chat-input"
            data-chat-input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe what to change in this module…"
            rows={2}
            disabled={editingWithAi}
            className="sn-scrollbar-none min-h-[52px] flex-1 resize-none rounded-2xl border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2.5 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:var(--blue)]/20 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={editingWithAi || !input.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white shadow-sm transition-all hover:bg-[color:var(--blue-h)] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Send message"
          >
            {editingWithAi ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </button>
        </div>
        <p className="mt-2 text-[11px] text-[color:var(--t3)]">
          <span className="font-medium text-[color:var(--t1)]">Enter</span> to send ·{' '}
          <span className="font-medium text-[color:var(--t1)]">Shift+Enter</span> for a new line
        </p>
      </div>
    </div>
  );
}
