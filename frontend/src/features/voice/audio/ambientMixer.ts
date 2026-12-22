/**
 * Realistic multi-layer Web Audio ambient mixer for SalesNest voice calls.
 *
 * Layers:
 * 1. Base bed (filtered room tone / road hum / office HVAC / cafe or airport murmur)
 *    with automatic smooth ducking whenever the customer OR rep speaks.
 * 2. Sporadic situation-specific cues (turn signal, espresso hiss, keyboard clacks,
 *    gym clink, airport PA chime, calendar ping, home rustle).
 * 3. Dynamic friction triggers (brief distraction spike on frustration_update or long
 *    rep monologues, scaled by difficulty).
 *
 * Exposes live mute & volume controls for the call HUD without mutating CallSetupConfig.
 */

export type AmbientSituation =
  | 'at_work'
  | 'driving'
  | 'rushed'
  | 'at_home'
  | 'gym'
  | 'quiet'
  | 'coffee_shop'
  | 'airport';

export interface AmbientMixerConfig {
  situation: AmbientSituation;
  mood?: string | null;
  difficulty?: string | null;
  layers?: string[];
  enabled?: boolean;
  initialVolume?: number; // 0..1
  initialMuted?: boolean;
}

export interface AmbientMixerController {
  start: (options?: { fadeInMs?: number }) => void;
  stop: (options?: { fadeOutMs?: number }) => void;
  setDucking: (ducked: boolean) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  triggerDistractionSpike: (intensity?: number) => void;
  label: string;
}

interface SituationSpec {
  label: string;
  baseGain: number;
  lowpassHz: number;
  pulseHz: number;
  pulseDepth: number;
  cueKind: 'keyboard' | 'turn_signal' | 'calendar' | 'home' | 'gym' | 'none' | 'espresso' | 'airport_pa';
  cueIntervalMs: [number, number];
}

const SITUATION_SPECS: Record<AmbientSituation, SituationSpec> = {
  at_work: {
    label: 'At work',
    baseGain: 0.042,
    lowpassHz: 1750,
    pulseHz: 0.08,
    pulseDepth: 0.14,
    cueKind: 'keyboard',
    cueIntervalMs: [5500, 11000],
  },
  driving: {
    label: 'Driving',
    baseGain: 0.068,
    lowpassHz: 820,
    pulseHz: 0.32,
    pulseDepth: 0.32,
    cueKind: 'turn_signal',
    cueIntervalMs: [7000, 14000],
  },
  rushed: {
    label: 'Rushed',
    baseGain: 0.048,
    lowpassHz: 1650,
    pulseHz: 0.16,
    pulseDepth: 0.22,
    cueKind: 'calendar',
    cueIntervalMs: [8000, 15000],
  },
  at_home: {
    label: 'At home',
    baseGain: 0.028,
    lowpassHz: 1300,
    pulseHz: 0.05,
    pulseDepth: 0.1,
    cueKind: 'home',
    cueIntervalMs: [9000, 17000],
  },
  gym: {
    label: 'Gym',
    baseGain: 0.072,
    lowpassHz: 1150,
    pulseHz: 0.55,
    pulseDepth: 0.36,
    cueKind: 'gym',
    cueIntervalMs: [6500, 13000],
  },
  quiet: {
    label: 'Quiet',
    baseGain: 0.012,
    lowpassHz: 850,
    pulseHz: 0.03,
    pulseDepth: 0.05,
    cueKind: 'none',
    cueIntervalMs: [20000, 30000],
  },
  coffee_shop: {
    label: 'Coffee shop',
    baseGain: 0.055,
    lowpassHz: 1550,
    pulseHz: 0.2,
    pulseDepth: 0.24,
    cueKind: 'espresso',
    cueIntervalMs: [7500, 14500],
  },
  airport: {
    label: 'Airport',
    baseGain: 0.058,
    lowpassHz: 1350,
    pulseHz: 0.14,
    pulseDepth: 0.22,
    cueKind: 'airport_pa',
    cueIntervalMs: [10000, 19000],
  },
};

export function normalizeAmbientSituation(raw: string | null | undefined): AmbientSituation {
  const s = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (s in SITUATION_SPECS) return s as AmbientSituation;
  if (s === 'office' || s === 'work') return 'at_work';
  if (s === 'home') return 'at_home';
  if (s === 'cafe' || s === 'coffee') return 'coffee_shop';
  if (s === 'car' || s === 'commuting') return 'driving';
  if (s === 'terminal') return 'airport';
  if (s === 'busy') return 'rushed';
  return 'at_work';
}

export function createAmbientMixer(config: AmbientMixerConfig): AmbientMixerController {
  const situation = normalizeAmbientSituation(config.situation);
  const spec = SITUATION_SPECS[situation];
  const difficultyScale =
    config.difficulty === 'hardcore'
      ? 1.25
      : config.difficulty === 'hard'
        ? 1.12
        : config.difficulty === 'easy'
          ? 0.85
          : 1.0;

  let ctx: AudioContext | null = null;
  let bedGain: GainNode | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let bedSource: AudioBufferSourceNode | null = null;
  let lfo: OscillatorNode | null = null;
  let cueTimer: ReturnType<typeof setTimeout> | null = null;
  let stopTimer: ReturnType<typeof setTimeout> | null = null;

  let running = false;
  let ducked = false;
  let muted = Boolean(config.initialMuted);
  let volume = Math.max(0, Math.min(1, config.initialVolume ?? 0.75));

  const targetMasterGain = () => {
    if (muted || config.enabled === false) return 0.0001;
    const duckFactor = ducked ? 0.35 : 1.0;
    return Math.max(0.0001, volume * duckFactor);
  };

  const applyMasterGain = (tau = 0.08) => {
    if (!ctx || !masterGain) return;
    const target = targetMasterGain();
    try {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(target, ctx.currentTime, tau);
    } catch {
      masterGain.gain.value = target;
    }
  };

  const playSporadicCue = (kind: SituationSpec['cueKind'], scale = 1.0) => {
    if (!ctx || !masterGain || !running || muted || kind === 'none') return;
    const now = ctx.currentTime;
    const gainScale = Math.min(1.5, scale * difficultyScale);

    try {
      if (kind === 'turn_signal') {
        // 4 subtle car blinker clicks
        for (let i = 0; i < 4; i += 1) {
          const t = now + i * 0.42;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = i % 2 === 0 ? 920 : 740;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.022 * gainScale, t + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.05);
        }
      } else if (kind === 'espresso' && noiseBuffer) {
        // Brief filtered steam hiss
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 3400;
        hp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.032 * gainScale, now + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        src.connect(hp);
        hp.connect(g);
        g.connect(masterGain);
        src.start(now);
        src.stop(now + 1.2);
      } else if (kind === 'keyboard') {
        // Soft cluster of 5 muffled key taps
        for (let i = 0; i < 5; i += 1) {
          const t = now + i * (0.09 + Math.random() * 0.06);
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 1400 + Math.random() * 500;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.012 * gainScale, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.03);
        }
      } else if (kind === 'airport_pa') {
        // Gentle 3-note airport boarding chime
        const notes = [659.25, 830.61, 987.77];
        for (let idx = 0; idx < notes.length; idx += 1) {
          const t = now + idx * 0.22;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = notes[idx];
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.018 * gainScale, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.6);
        }
      } else if (kind === 'calendar') {
        // Soft double meeting reminder ping
        const tones = [880, 1174.66];
        for (let idx = 0; idx < tones.length; idx += 1) {
          const t = now + idx * 0.14;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = tones[idx];
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.015 * gainScale, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.3);
        }
      } else if (kind === 'gym') {
        // Distant muffled weight clink
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 320;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.025 * gainScale, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.18);
      } else if (kind === 'home' && noiseBuffer) {
        // Soft rustle / domestic movement
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1100;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.016 * gainScale, now + 0.1);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        src.connect(bp);
        bp.connect(g);
        g.connect(masterGain);
        src.start(now);
        src.stop(now + 0.6);
      }
    } catch {
      /* ignore closed AudioContext */
    }
  };

  const scheduleNextCue = () => {
    if (!running || spec.cueKind === 'none') return;
    const [minMs, maxMs] = spec.cueIntervalMs;
    const delay = minMs + Math.random() * Math.max(500, maxMs - minMs);
    cueTimer = setTimeout(() => {
      if (!running) return;
      playSporadicCue(spec.cueKind, 1.0);
      scheduleNextCue();
    }, delay);
  };

  const cleanup = () => {
    if (cueTimer) {
      clearTimeout(cueTimer);
      cueTimer = null;
    }
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    try {
      lfo?.stop();
      bedSource?.stop();
    } catch {
      /* already stopped */
    }
    lfo = null;
    bedSource = null;
    bedGain = null;
    masterGain = null;
    noiseBuffer = null;
    const current = ctx;
    ctx = null;
    if (current) {
      void current.close().catch(() => undefined);
    }
  };

  return {
    label: spec.label,

    start: (startOpts) => {
      if (running || config.enabled === false || typeof window === 'undefined') return;
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;

      try {
        running = true;
        ctx = new AC();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }

        // Pink-ish noise buffer (2.5s seamless loop)
        const seconds = 2.5;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i += 1) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.4;
        }
        noiseBuffer = buffer;

        bedSource = ctx.createBufferSource();
        bedSource.buffer = buffer;
        bedSource.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = spec.lowpassHz;
        filter.Q.value = 0.7;

        bedGain = ctx.createGain();
        bedGain.gain.value = spec.baseGain * difficultyScale;

        masterGain = ctx.createGain();
        masterGain.gain.value = 0.0001;

        if (spec.pulseDepth > 0 && spec.pulseHz > 0) {
          lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.value = spec.pulseHz;
          const lfoGain = ctx.createGain();
          lfoGain.gain.value = spec.baseGain * spec.pulseDepth;
          lfo.connect(lfoGain);
          lfoGain.connect(bedGain.gain);
          lfo.start();
        }

        bedSource.connect(filter);
        filter.connect(bedGain);
        bedGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        bedSource.start();

        const fadeInMs = Math.max(50, Math.min(1000, startOpts?.fadeInMs ?? 280));
        applyMasterGain(fadeInMs / 1000);
        scheduleNextCue();
      } catch {
        running = false;
        cleanup();
      }
    },

    stop: (stopOpts) => {
      if (!running && !ctx) return;
      running = false;
      if (cueTimer) {
        clearTimeout(cueTimer);
        cueTimer = null;
      }
      const fadeOutMs = Math.max(0, Math.min(600, stopOpts?.fadeOutMs ?? 160));
      if (ctx && masterGain && fadeOutMs > 0) {
        try {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, fadeOutMs / 3000);
          stopTimer = setTimeout(cleanup, fadeOutMs + 40);
          return;
        } catch {
          /* fall through */
        }
      }
      cleanup();
    },

    setDucking: (nextDucked) => {
      if (ducked === nextDucked) return;
      ducked = nextDucked;
      applyMasterGain(0.08);
    },

    setMuted: (nextMuted) => {
      muted = nextMuted;
      applyMasterGain(0.06);
    },

    setVolume: (nextVol) => {
      volume = Math.max(0, Math.min(1, nextVol));
      applyMasterGain(0.06);
    },

    triggerDistractionSpike: (intensity = 1.0) => {
      if (!running || muted) return;
      playSporadicCue(spec.cueKind === 'none' ? 'calendar' : spec.cueKind, intensity);
    },
  };
}
