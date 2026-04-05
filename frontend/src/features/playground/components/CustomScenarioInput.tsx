'use client';

import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CustomScenarioInputProps {
  onSubmit: (prompt: string) => Promise<void>;
  className?: string;
}

export function CustomScenarioInput({ onSubmit, className }: CustomScenarioInputProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    try {
      await onSubmit(trimmed);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Something went wrong. Please try again.';
      setError(message);
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div
      className={cn(
        'rounded-2xl border border-border/80 bg-gradient-to-br from-card to-muted/25 shadow-card not-italic font-sans',
        'p-4 sm:p-5',
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10"
            aria-hidden
          >
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <input
            type="text"
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Describe your client… (e.g., seller stuck on Zillow price, first-time buyer with cold feet)"
            disabled={loading}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/55
              outline-none disabled:opacity-60"
          />
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!prompt.trim() || loading}
          className="shrink-0 px-5 py-2.5 bg-primary rounded-xl text-white text-xs font-bold
            shadow-btn-3d transition-all duration-100 hover:brightness-110
            active:shadow-btn-3d-active active:translate-y-[3px]
            disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:active:translate-y-0
            flex items-center justify-center gap-1.5 sm:min-w-[88px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Creating...
            </>
          ) : (
            'Go'
          )}
        </button>
      </div>
      {error ? (
        <p className="mt-3 text-xs leading-relaxed text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
