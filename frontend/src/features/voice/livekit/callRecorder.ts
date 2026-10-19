/**
 * Records a LiveKit practice call (rep mic + AI customer) into one compressed audio
 * file in the browser and uploads it after hang-up, so reps can replay the call and
 * the objections they missed from history.
 */

import { RoomEvent, Track, type Room } from 'livekit-client';
import { authFetch } from '@/lib/api/authFetch';
import { createLogger, withError } from '@/lib/logging';

const log = createLogger('voice.recorder');

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];
const AUDIO_BITS_PER_SECOND = 32_000;
/** Shorter recordings are hang-ups before anyone spoke; not worth storing. */
const MIN_RECORDING_MS = 2_000;
const UPLOAD_RETRY_DELAYS_MS = [0, 2_000, 6_000];

export type CallRecordingStatus = 'recording' | 'uploading' | 'saved' | 'failed';

const statusBySession = new Map<string, CallRecordingStatus>();
const listeners = new Set<() => void>();

function setStatus(sessionId: string, status: CallRecordingStatus) {
  statusBySession.set(sessionId, status);
  listeners.forEach((fn) => fn());
}

export function getCallRecordingStatus(sessionId: string): CallRecordingStatus | null {
  return statusBySession.get(sessionId) ?? null;
}

export function subscribeCallRecordingStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type ActiveRecording = {
  sessionId: string;
  room: Room;
  ctx: AudioContext;
  dest: MediaStreamAudioDestinationNode;
  recorder: MediaRecorder;
  chunks: Blob[];
  mimeType: string;
  startedAtMs: number;
  trackIds: Set<string>;
  sources: MediaStreamAudioSourceNode[];
  onTrackSubscribed: (...args: unknown[]) => void;
  onLocalTrackPublished: (...args: unknown[]) => void;
};

let active: ActiveRecording | null = null;
let primedCtx: AudioContext | null = null;

/**
 * Call from a click handler (e.g. "Allow microphone"). Browsers keep an AudioContext
 * created outside a user gesture suspended, which would record silence.
 */
export function primeCallRecording(): void {
  if (typeof AudioContext === 'undefined') return;
  if (!primedCtx || primedCtx.state === 'closed') primedCtx = new AudioContext();
  void primedCtx.resume().catch(() => undefined);
}

function takeAudioContext(): AudioContext {
  const ctx = primedCtx && primedCtx.state !== 'closed' ? primedCtx : new AudioContext();
  primedCtx = null;
  void ctx.resume().catch(() => undefined);
  return ctx;
}

function pickMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const type of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function addTrack(rec: ActiveRecording, track: MediaStreamTrack | undefined) {
  if (!track || track.kind !== 'audio' || rec.trackIds.has(track.id)) return;
  try {
    const source = rec.ctx.createMediaStreamSource(new MediaStream([track]));
    source.connect(rec.dest);
    rec.sources.push(source);
    rec.trackIds.add(track.id);
  } catch (err) {
    log.warn('recorder_add_track_failed', withError(err));
  }
}

function addRoomTracks(rec: ActiveRecording) {
  const mic = rec.room.localParticipant.getTrackPublication(Track.Source.Microphone);
  addTrack(rec, mic?.track?.mediaStreamTrack);
  rec.room.remoteParticipants.forEach((participant) => {
    participant.audioTrackPublications.forEach((pub) => {
      addTrack(rec, pub.track?.mediaStreamTrack);
    });
  });
}

/** Start recording once the AI customer has joined. Safe to call more than once. */
export function startCallRecording(room: Room, sessionId: string): void {
  if (!sessionId || active?.sessionId === sessionId) return;
  if (active) void stopCallRecording();

  const mimeType = pickMimeType();
  if (mimeType === null || typeof AudioContext === 'undefined') {
    log.warn('recorder_unsupported');
    return;
  }

  try {
    const ctx = takeAudioContext();
    const dest = ctx.createMediaStreamDestination();
    const recorder = new MediaRecorder(dest.stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });

    const rec: ActiveRecording = {
      sessionId,
      room,
      ctx,
      dest,
      recorder,
      chunks: [],
      mimeType: recorder.mimeType || mimeType || 'audio/webm',
      startedAtMs: Date.now(),
      trackIds: new Set(),
      sources: [],
      onTrackSubscribed: (track) => {
        const t = track as { kind?: string; mediaStreamTrack?: MediaStreamTrack };
        if (t.kind === Track.Kind.Audio) addTrack(rec, t.mediaStreamTrack);
      },
      onLocalTrackPublished: (publication) => {
        const p = publication as { track?: { mediaStreamTrack?: MediaStreamTrack } };
        addTrack(rec, p.track?.mediaStreamTrack);
      },
    };

    addRoomTracks(rec);
    room.on(RoomEvent.TrackSubscribed, rec.onTrackSubscribed);
    room.on(RoomEvent.LocalTrackPublished, rec.onLocalTrackPublished);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) rec.chunks.push(ev.data);
    };
    recorder.start(1_000);
    active = rec;
    setStatus(sessionId, 'recording');
    log.info('recorder_started', { sessionId, mimeType: rec.mimeType });

    void authFetch(`/api/training/sessions/${encodeURIComponent(sessionId)}/recording/start`, {
      method: 'POST',
    }).catch(() => undefined);
  } catch (err) {
    log.warn('recorder_start_failed', withError(err));
  }
}

async function uploadRecording(
  sessionId: string,
  blob: Blob,
  durationMs: number,
  startedAtMs: number,
): Promise<void> {
  setStatus(sessionId, 'uploading');
  const qs = new URLSearchParams({
    duration_ms: String(Math.round(durationMs)),
    client_started_at_ms: String(startedAtMs),
  });
  const contentType = blob.type.split(';')[0] || 'audio/webm';
  for (const delay of UPLOAD_RETRY_DELAYS_MS) {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const res = await authFetch(
      `/api/training/sessions/${encodeURIComponent(sessionId)}/recording?${qs}`,
      {
        method: 'PUT',
        body: blob,
        headers: { 'Content-Type': contentType },
        timeoutMs: 180_000,
      },
    );
    if (!res.error) {
      setStatus(sessionId, 'saved');
      log.info('recorder_uploaded', { sessionId, bytes: blob.size, durationMs });
      return;
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) break;
  }
  setStatus(sessionId, 'failed');
  log.warn('recorder_upload_failed', { sessionId });
}

/** Stop recording and upload in the background (survives route changes). */
export function stopCallRecording(): Promise<void> {
  const rec = active;
  if (!rec) return Promise.resolve();
  active = null;
  rec.room.off(RoomEvent.TrackSubscribed, rec.onTrackSubscribed);
  rec.room.off(RoomEvent.LocalTrackPublished, rec.onLocalTrackPublished);

  return new Promise<void>((resolve) => {
    const finish = () => {
      rec.sources.forEach((s) => {
        try {
          s.disconnect();
        } catch {
          /* already disconnected */
        }
      });
      void rec.ctx.close().catch(() => undefined);
      const durationMs = Date.now() - rec.startedAtMs;
      const blob = new Blob(rec.chunks, { type: rec.mimeType });
      if (durationMs < MIN_RECORDING_MS || blob.size === 0) {
        statusBySession.delete(rec.sessionId);
        listeners.forEach((fn) => fn());
        resolve();
        return;
      }
      void uploadRecording(rec.sessionId, blob, durationMs, rec.startedAtMs).finally(resolve);
    };

    if (rec.recorder.state === 'inactive') {
      finish();
      return;
    }
    rec.recorder.onstop = finish;
    try {
      rec.recorder.requestData();
      rec.recorder.stop();
    } catch {
      finish();
    }
  });
}
