'use client';

import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';

interface CustomScenarioInputProps {
  onSubmit: (prompt: string) => Promise<void>;
}

export function CustomScenarioInput({ onSubmit }: CustomScenarioInputProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    try {
      await onSubmit(trimmed);
    } catch {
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
    <div className="bg-card rounded-2xl border border-border shadow-card p-4 not-italic font-sans">
      <div className="flex items-center gap-3">
        <Sparkles className="w-4 h-4 text-primary shrink-0" />
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Describe your client… (e.g., seller stuck on Zillow price, first-time buyer with cold feet)"
          disabled={loading}
          className="flex-1 bg-transparent text-sm text-foreground not-italic font-normal placeholder:text-muted-foreground/60
            outline-none disabled:opacity-60"
        />
        <button
          onClick={handleSubmit}
          disabled={!prompt.trim() || loading}
          className="px-4 py-2 bg-primary rounded-xl text-white text-xs font-bold
            shadow-btn-3d transition-all duration-100 hover:brightness-110
            active:shadow-btn-3d-active active:translate-y-[3px]
            disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:active:translate-y-0
            flex items-center gap-1.5 shrink-0"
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
    </div>
  );
}
