/**
 * Browser speechSynthesis helpers for /mockcourse sandbox narration.
 * Keep this close to production useBlockNarration — over-tuning voices/cancel
 * often causes silent failures (esp. Chrome + React Strict Mode).
 */

export function warmSpeechVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  synth.getVoices();
  synth.addEventListener('voiceschanged', () => synth.getVoices(), { once: true });
}

/** Call from a click handler so later speak() calls are allowed. */
export function primeSpeechFromGesture() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  try {
    synth.resume();
  } catch {
    /* noop */
  }
}

export function speakUtterance(
  text: string,
  opts?: {
    onEnd?: () => void;
    onError?: () => void;
    rate?: number;
    pitch?: number;
  },
): SpeechSynthesisUtterance | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const trimmed = text.trim();
  if (!trimmed) {
    opts?.onEnd?.();
    return null;
  }

  const synth = window.speechSynthesis;
  try {
    synth.resume();
  } catch {
    /* noop */
  }

  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.rate = opts?.rate ?? 1;
  if (opts?.pitch != null) utterance.pitch = opts.pitch;

  let settled = false;
  const finish = (fn?: () => void) => {
    if (settled) return;
    settled = true;
    fn?.();
  };

  utterance.onend = () => finish(opts?.onEnd);
  utterance.onerror = (ev) => {
    if (ev.error === 'interrupted' || ev.error === 'canceled') {
      finish();
      return;
    }
    finish(opts?.onError);
  };

  synth.speak(utterance);

  // Chrome can leave the synth paused; nudge it after speak.
  window.setTimeout(() => {
    try {
      if (synth.paused) synth.resume();
    } catch {
      /* noop */
    }
  }, 50);

  return utterance;
}

export function cancelSpeech() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}
