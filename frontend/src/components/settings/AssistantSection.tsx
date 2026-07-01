'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Database, Loader2, Sliders, Volume2 } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { SETTINGS_SELECT_TRIGGER } from '@/components/settings/settingsFormTokens';
import { isLocalMode } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const LS_KEY = 'sn-ai-assistant';

const PRESETS = [
  { id: 'friendly', label: 'Friendly', desc: 'Warm, approachable, conversational' },
  { id: 'professional', label: 'Professional', desc: 'Polished, direct, business-focused' },
  { id: 'direct', label: 'Direct', desc: 'Concise, no-fluff, straight to the point' },
  { id: 'empathetic', label: 'Empathetic', desc: 'Listening, patient, understanding' },
] as const;

type PresetId = (typeof PRESETS)[number]['id'];

type AssistantPayload = {
  ocean_preset: string;
  tts_speed: number;
  auto_start: boolean;
  barge_in: boolean;
  filler_words: boolean;
  response_length: string;
  memory_enabled: boolean;
};

function defaultAssistant(): AssistantPayload {
  return {
    ocean_preset: 'professional',
    tts_speed: 1.0,
    auto_start: false,
    barge_in: true,
    filler_words: true,
    response_length: 'moderate',
    memory_enabled: true,
  };
}

function normalizeAssistant(raw: Record<string, unknown> | null | undefined): AssistantPayload {
  const b = defaultAssistant();
  if (!raw || typeof raw !== 'object') return b;
  const preset =
    typeof raw.ocean_preset === 'string' && PRESETS.some((p) => p.id === raw.ocean_preset)
      ? (raw.ocean_preset as PresetId)
      : b.ocean_preset;
  let tts = b.tts_speed;
  if (typeof raw.tts_speed === 'number' && !Number.isNaN(raw.tts_speed)) {
    tts = Math.round(Math.max(0.75, Math.min(1.5, raw.tts_speed)) * 100) / 100;
  }
  const rl =
    raw.response_length === 'brief' || raw.response_length === 'moderate' || raw.response_length === 'elaborate'
      ? raw.response_length
      : b.response_length;
  return {
    ocean_preset: preset,
    tts_speed: tts,
    auto_start: Boolean(raw.auto_start),
    barge_in: raw.barge_in !== false,
    filler_words: raw.filler_words !== false,
    response_length: rl,
    memory_enabled: raw.memory_enabled !== false,
  };
}

function readLocalAssistant(): AssistantPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const s = localStorage.getItem(LS_KEY);
    if (!s) return null;
    const o = JSON.parse(s) as unknown;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    return normalizeAssistant(o as Record<string, unknown>);
  } catch {
    return null;
  }
}

function writeLocalAssistant(a: AssistantPayload) {
  localStorage.setItem(LS_KEY, JSON.stringify(a));
}

function PushToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
      <div className="flex-1 min-w-0 pr-4">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {description ? <p className="text-xs text-muted-foreground mt-0.5">{description}</p> : null}
      </div>
      <div className="flex flex-col items-center gap-1 shrink-0">
        <span className="text-[10px] font-bold text-muted-foreground tracking-wide">PUSH</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={cn(
            'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            checked ? 'bg-primary' : 'bg-muted'
          )}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
              checked ? 'translate-x-6' : 'translate-x-1'
            )}
          />
        </button>
      </div>
    </div>
  );
}

export function SettingsAssistantSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [preset, setPreset] = useState<PresetId>('professional');
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [autoStart, setAutoStart] = useState(false);
  const [bargeIn, setBargeIn] = useState(true);
  const [fillerWords, setFillerWords] = useState(true);
  const [responseLength, setResponseLength] = useState<'brief' | 'moderate' | 'elaborate'>('moderate');
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const applyPayload = useCallback((a: AssistantPayload) => {
    setPreset((a.ocean_preset as PresetId) || 'professional');
    setTtsSpeed(a.tts_speed);
    setAutoStart(a.auto_start);
    setBargeIn(a.barge_in);
    setFillerWords(a.filler_words);
    setResponseLength(a.response_length as 'brief' | 'moderate' | 'elaborate');
    setMemoryEnabled(a.memory_enabled);
  }, []);

  useEffect(() => {
    const load = async () => {
      if (isLocalMode) {
        const local = readLocalAssistant();
        applyPayload(local ?? defaultAssistant());
        return;
      }
      const { data } = await api.get<{ assistant?: Record<string, unknown> }>('/api/settings/assistant');
      if (data?.assistant) {
        applyPayload(normalizeAssistant(data.assistant));
        return;
      }
      const local = readLocalAssistant();
      applyPayload(local ?? defaultAssistant());
    };
    void load();
  }, [applyPayload]);

  const buildPayload = useCallback(
    (): AssistantPayload => ({
      ocean_preset: preset,
      tts_speed: ttsSpeed,
      auto_start: autoStart,
      barge_in: bargeIn,
      filler_words: fillerWords,
      response_length: responseLength,
      memory_enabled: memoryEnabled,
    }),
    [preset, ttsSpeed, autoStart, bargeIn, fillerWords, responseLength, memoryEnabled]
  );

  const handleSave = async () => {
    const body = buildPayload();
    setSaving(true);
    try {
      if (isLocalMode) {
        writeLocalAssistant(body);
        showToast('Hatch settings saved locally (dev mode).');
        return;
      }
      const { error } = await api.patch<{ ok?: boolean; assistant?: Record<string, unknown> }>(
        '/api/settings/assistant',
        body
      );
      if (error) {
        showToast(error, 'error');
        return;
      }
      writeLocalAssistant(body);
      showToast('AI coach settings saved!');
    } finally {
      setSaving(false);
    }
  };

  const ttsMin = 0.75;
  const ttsMax = 1.5;
  const ttsPct = ((ttsSpeed - ttsMin) / (ttsMax - ttsMin)) * 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">AI coach</h1>
        <p className="text-muted-foreground mt-1">
          Configure your practice partner&apos;s behaviour and voice during roleplay sessions.
        </p>
      </div>
      <div className="h-px bg-border" />

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Sliders className="w-4 h-4 text-primary shrink-0" />
            Persona Behaviour
          </CardTitle>
          <CardDescription>Choose how your practice prospect behaves during calls</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3">
            {PRESETS.map(({ id, label, desc }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPreset(id)}
                className={cn(
                  'p-4 rounded-xl border-2 text-left transition-colors',
                  preset === id
                    ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                    : 'border-border hover:border-border-strong'
                )}
              >
                <p className="text-sm font-semibold text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-primary shrink-0" />
            Voice Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">TTS Speed: {ttsSpeed.toFixed(1)}x</Label>
            <input
              type="range"
              min={ttsMin}
              max={ttsMax}
              step={0.05}
              value={ttsSpeed}
              onChange={(e) => setTtsSpeed(parseFloat(e.target.value))}
              className={cn(
                'w-full h-2 rounded-full appearance-none cursor-pointer',
                '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4',
                '[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-background [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:shadow-sm',
                '[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-background [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary'
              )}
              style={{
                background: `linear-gradient(to right, hsl(var(--primary)) 0%, hsl(var(--primary)) ${ttsPct}%, hsl(var(--muted)) ${ttsPct}%, hsl(var(--muted)) 100%)`,
              }}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>0.75x (Slow)</span>
              <span>1.0x (Normal)</span>
              <span>1.5x (Fast)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base">Call Behaviour</CardTitle>
        </CardHeader>
        <CardContent>
          <PushToggleRow
            label="Auto-start conversation"
            description="Hatch begins speaking when call starts"
            checked={autoStart}
            onChange={setAutoStart}
          />
          <PushToggleRow
            label="Barge-in enabled"
            description="You can interrupt Hatch mid-sentence"
            checked={bargeIn}
            onChange={setBargeIn}
          />
          <PushToggleRow
            label="Filler words"
            description="Hatch uses natural fillers (um, you know, like)"
            checked={fillerWords}
            onChange={setFillerWords}
          />
          <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
            <div>
              <p className="text-sm font-semibold text-foreground">Response length</p>
              <p className="text-xs text-muted-foreground mt-0.5">How long Hatch responses are</p>
            </div>
            <Select value={responseLength} onValueChange={(v) => setResponseLength(v as typeof responseLength)}>
              <SelectTrigger className={cn(SETTINGS_SELECT_TRIGGER, 'w-32 shrink-0')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="brief">Brief</SelectItem>
                <SelectItem value="moderate">Moderate</SelectItem>
                <SelectItem value="elaborate">Elaborate</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Database className="w-4 h-4 text-primary shrink-0" />
            Memory
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PushToggleRow
            label="Remember conversation context"
            description="Hatch remembers previous turns in the call"
            checked={memoryEnabled}
            onChange={setMemoryEnabled}
          />
        </CardContent>
      </Card>

      <Button type="button" onClick={() => void handleSave()} disabled={saving} className="rounded-lg gap-2">
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving...
          </>
        ) : (
          <>
            <Check className="w-4 h-4" />
            Save Hatch Settings
          </>
        )}
      </Button>
    </div>
  );
}
