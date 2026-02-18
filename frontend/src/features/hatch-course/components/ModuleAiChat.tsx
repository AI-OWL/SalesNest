'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, Loader2, Bot, User } from 'lucide-react';
import { useHatchCourseStore } from '@/store/hatchCourseStore';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  changes?: { action: string; target: string; details: string }[];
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
  const { editWithAi, editingWithAi, editChanges } = useHatchCourseStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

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

    // Scope the instruction to this module
    const scopedInstruction = `In module '${moduleTitle}': ${text}`;
    const success = await editWithAi(courseId, scopedInstruction);

    const assistantMsg: ChatMessage = {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      content: success
        ? 'Changes applied successfully.'
        : 'Something went wrong. Please try again.',
      changes: success ? (useHatchCourseStore.getState().editChanges ?? undefined) : undefined,
    };
    setMessages((prev) => [...prev, assistantMsg]);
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
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border shrink-0">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">AI Editor</h3>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-4 min-h-0">
        {messages.length === 0 && (
          <div className="text-center py-8">
            <Bot className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground mb-4">
              Ask the AI to edit this module. Changes will be applied automatically.
            </p>
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground font-medium">Try:</p>
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleExampleClick(prompt)}
                  className="block w-full text-left px-3 py-2 text-xs rounded-lg border border-border bg-surface text-muted-foreground hover:border-primary/30 hover:text-foreground transition-all"
                >
                  &ldquo;{prompt}&rdquo;
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : ''}`}>
            {msg.role === 'assistant' && (
              <div className="shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
                <Bot className="w-3.5 h-3.5 text-primary" />
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface border border-border text-foreground'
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
            </div>
            {msg.role === 'user' && (
              <div className="shrink-0 w-6 h-6 rounded-full bg-foreground/10 flex items-center justify-center">
                <User className="w-3.5 h-3.5 text-foreground" />
              </div>
            )}
          </div>
        ))}

        {editingWithAi && (
          <div className="flex gap-2.5">
            <div className="shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
              <Bot className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm text-muted-foreground flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Thinking...
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-border p-3">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tell AI what to change..."
            rows={1}
            disabled={editingWithAi}
            className="flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={editingWithAi || !input.trim()}
            className="shrink-0 p-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
