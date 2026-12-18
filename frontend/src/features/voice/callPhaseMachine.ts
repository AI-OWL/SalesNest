/**
 * Pure call-phase & ringtone lifecycle transitions for LiveKit training calls.
 *
 * Guarantees:
 * - Ringtone starts immediately on Start Call (connecting/ringing) when `ringtoneEnabled` is true.
 * - Stays ringing while LiveKit connects until BOTH room connected AND remote audio or `agent_ready` arrives.
 * - Stops cleanly on connected, error, cancel, or unmount.
 */

export type CallPhase = 'idle' | 'connecting' | 'ringing' | 'connected' | 'ended';

export type CallLifecycleEvent =
  | { type: 'start_call'; ringtoneEnabled: boolean }
  | { type: 'token_fetched' }
  | { type: 'room_connected' }
  | { type: 'agent_ready' }
  | { type: 'remote_audio_track' }
  | { type: 'cancel' }
  | { type: 'error' }
  | { type: 'call_ended' }
  | { type: 'reset' };

export interface CallLifecycleSnapshot {
  phase: CallPhase;
  ringtoneEnabled: boolean;
  ringtoneActive: boolean;
  ambientActive: boolean;
  roomConnected: boolean;
  agentReady: boolean;
}

export function createInitialCallLifecycle(ringtoneEnabled = true): CallLifecycleSnapshot {
  return {
    phase: 'idle',
    ringtoneEnabled,
    ringtoneActive: false,
    ambientActive: false,
    roomConnected: false,
    agentReady: false,
  };
}

export function transitionCallLifecycle(
  state: CallLifecycleSnapshot,
  event: CallLifecycleEvent,
): CallLifecycleSnapshot {
  switch (event.type) {
    case 'start_call':
      return {
        phase: 'connecting',
        ringtoneEnabled: event.ringtoneEnabled,
        ringtoneActive: event.ringtoneEnabled,
        ambientActive: false,
        roomConnected: false,
        agentReady: false,
      };
    case 'token_fetched':
      if (state.phase === 'ended' || state.phase === 'idle') return state;
      return {
        ...state,
        phase: 'ringing',
        ringtoneActive: state.ringtoneEnabled,
      };
    case 'room_connected': {
      if (state.phase === 'ended' || state.phase === 'idle') return state;
      const connected = state.agentReady;
      return {
        ...state,
        roomConnected: true,
        phase: connected ? 'connected' : 'ringing',
        ringtoneActive: connected ? false : state.ringtoneEnabled,
        ambientActive: connected,
      };
    }
    case 'agent_ready':
    case 'remote_audio_track': {
      if (state.phase === 'ended' || state.phase === 'idle') return state;
      const connected = state.roomConnected;
      return {
        ...state,
        agentReady: true,
        phase: connected ? 'connected' : 'ringing',
        ringtoneActive: connected ? false : state.ringtoneEnabled,
        ambientActive: connected,
      };
    }
    case 'cancel':
    case 'error':
    case 'call_ended':
      return {
        ...state,
        phase: 'ended',
        ringtoneActive: false,
        ambientActive: false,
      };
    case 'reset':
      return createInitialCallLifecycle(state.ringtoneEnabled);
    default:
      return state;
  }
}
