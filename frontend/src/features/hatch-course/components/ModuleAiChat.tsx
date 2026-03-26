'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, Loader2, Bot, User, Check, ArrowRight } from 'lucide-react';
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
            className={`w-full text-left px-4 py-2.5 text-xs rounded-xl border transition-all flex items-center gap-2 ${
              disabled
                ? 'border-border/50 bg-surface/50 text-muted-foreground cursor-not-allowed opacity-60'
                : isSelected
                  ? 'border-primary ring-2 ring-primary/30 bg-primary/10 text-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-surface-alt hover:shadow-soft'
            }`}
          >
            {allowMultiple && (
              <span className={`shrink-0 w-3.5 h-3.5 rounded border flex items-center justify-center ${
                isSelected ? 'bg-primary border-primary' : 'border-border'
              }`}>
                {isSelected && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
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
          className="px-3 py-1.5 text-xs rounded-xl border border-border text-muted-foreground hover:border-primary/50 hover:text-foreground transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          Other...
        </button>
        {selected.size > 0 && !disabled && (
          <button
            type="button"
            onClick={handleSend}
            className="px-3 py-1.5 text-xs rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover transition-colors flex items-center gap-1 shadow-soft"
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
}

const EXAMPLE_PROMPTS = [
  'Rewrite the quiz to have 3 questions',
  'Add a reflection block at the end',
  'Make the intro shorter and punchier',
  'Add more about objection handling',
  'This read block is too long, split it',
];

export function ModuleAiChat({ courseId, moduleTitle }: ModuleAiChatProps) {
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
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border bg-surface-alt shrink-0">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">AI Editor</h3>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4 min-h-0">
        {messages.length === 0 && (
          <div className="py-8">
            <div className="text-center mb-8">
              <Sparkles className="w-8 h-8 text-primary mx-auto mb-3" />
              <p className="text-base font-medium text-foreground mb-0.5">
                What would you like to change?
              </p>
              <p className="text-sm text-muted-foreground">
                Edits are applied automatically.
              </p>
            </div>
            <div className="space-y-0.5">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleExampleClick(prompt)}
                  className="group flex items-center gap-2.5 w-full text-left px-3 py-2 text-sm rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-alt transition-colors"
                >
                  <ArrowRight className="w-3 h-3 shrink-0 text-primary/0 group-hover:text-primary transition-colors" />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : ''}`}>
            {msg.role === 'assistant' && (
              <div className="shrink-0 w-7 h-7 rounded-full bg-violet-500/10 flex items-center justify-center">
                <Bot className="w-3.5 h-3.5 text-violet-500" />
              </div>
            )}
            <div
              className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground shadow-soft'
                  : 'bg-card border border-border text-foreground shadow-soft'
              }`}
            >
              <p>{msg.content}</p>
              {msg.changes && msg.changes.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-border/50 pt-2">
                  {msg.changes.map((change, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded font-medium ${
                          change.action === 'add'
                            ? 'bg-success/20 text-success'
                            : change.action === 'remove'
                              ? 'bg-destructive/20 text-destructive'
                              : change.action === 'edit'
                                ? 'bg-primary/20 text-primary'
                                : 'bg-accent/20 text-accent'
                        }`}
                      >
                        {change.action}
                      </span>
                      <span className="text-muted-foreground">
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
              <div className="shrink-0 w-7 h-7 rounded-full bg-foreground/10 flex items-center justify-center">
                <User className="w-3.5 h-3.5 text-foreground" />
              </div>
            )}
          </div>
        ))}

        {editingWithAi && (
          <div className="flex gap-2.5">
            <div className="shrink-0 w-7 h-7 rounded-full bg-violet-500/10 flex items-center justify-center">
              <Bot className="w-3.5 h-3.5 text-violet-500" />
            </div>
            <div className="bg-card border border-border rounded-xl px-4 py-3 text-sm shadow-soft space-y-2">
              {editStreamPhase === 'thinking' && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Thinking...
                </div>
              )}
              {editStreamPhase === 'executing' && editCurrentTool && (
                <div className="flex items-center gap-2 text-foreground text-xs">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  Applying {editCurrentTool.name.replace(/_/g, ' ')} ({editCurrentTool.index + 1}/{editCurrentTool.total})
                </div>
              )}
              {editStreamChanges.length > 0 && (
                <div className="space-y-1 border-t border-border/50 pt-1.5">
                  {editStreamChanges.map((change, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <Check className="w-3 h-3 shrink-0 text-success mt-0.5" />
                      <span className="text-muted-foreground">{change.details}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-border p-4 bg-surface-alt">
        <div className="flex gap-2">
          <textarea
            data-chat-input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tell AI what to change..."
            rows={1}
            disabled={editingWithAi}
            className="flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm min-h-[44px] placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/20 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={editingWithAi || !input.trim()}
            className="shrink-0 p-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover hover:shadow-soft disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
