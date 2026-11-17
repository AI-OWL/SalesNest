'use client'

/**
 * Soft procedural ambient bed for practice calls.
 * Uses Web Audio (filtered noise) — no asset downloads — so location noise is always available.
 * Ducks slightly while the AI speaks so the buyer stays intelligible.
 */

import { useEffect, useRef } from 'react'
import {
  ambientProfileFor,
  resolveAmbientSetting,
  type AmbientSetting,
} from './scenarioAmbient'

type AmbientMeta = Parameters<typeof resolveAmbientSetting>[0]

type Options = {
  enabled: boolean
  meta?: AmbientMeta | null
  /** Duck bed while agent TTS is playing */
  duck?: boolean
  settingOverride?: AmbientSetting | null
}

export function useScenarioAmbientBed({
  enabled,
  meta,
  duck = false,
  settingOverride,
}: Options): { setting: AmbientSetting; label: string } {
  const setting =
    settingOverride ?? resolveAmbientSetting(meta ?? {})
  const profile = ambientProfileFor(setting)
  const ctxRef = useRef<AudioContext | null>(null)
  const gainRef = useRef<GainNode | null>(null)

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    let ctx: AudioContext | null = null
    let source: AudioBufferSourceNode | null = null
    let filter: BiquadFilterNode | null = null
    let gain: GainNode | null = null
    let lfo: OscillatorNode | null = null
    let lfoGain: GainNode | null = null

    const start = async () => {
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        ctx = new AC()
        if (ctx.state === 'suspended') await ctx.resume()
        if (cancelled) {
          void ctx.close()
          return
        }

        // Soft pink-ish noise buffer (~2s loop)
        const seconds = 2
        const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
        const data = buffer.getChannelData(0)
        let last = 0
        for (let i = 0; i < data.length; i += 1) {
          const white = Math.random() * 2 - 1
          last = (last + 0.02 * white) / 1.02
          data[i] = last * 3.5
        }

        source = ctx.createBufferSource()
        source.buffer = buffer
        source.loop = true

        filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = profile.lowpassHz
        filter.Q.value = 0.7

        gain = ctx.createGain()
        gain.gain.value = profile.gain

        if (profile.pulseDepth > 0 && profile.pulseHz > 0) {
          lfo = ctx.createOscillator()
          lfo.type = 'sine'
          lfo.frequency.value = profile.pulseHz
          lfoGain = ctx.createGain()
          lfoGain.gain.value = profile.gain * profile.pulseDepth
          lfo.connect(lfoGain)
          lfoGain.connect(gain.gain)
          lfo.start()
        }

        source.connect(filter)
        filter.connect(gain)
        gain.connect(ctx.destination)
        source.start()

        ctxRef.current = ctx
        gainRef.current = gain
      } catch {
        /* Ambient is optional — never block the call */
      }
    }

    void start()

    return () => {
      cancelled = true
      try {
        lfo?.stop()
        source?.stop()
      } catch {
        /* already stopped */
      }
      void ctx?.close()
      ctxRef.current = null
      gainRef.current = null
    }
  }, [enabled, profile.gain, profile.lowpassHz, profile.pulseDepth, profile.pulseHz, setting])

  useEffect(() => {
    const gain = gainRef.current
    const ctx = ctxRef.current
    if (!gain || !ctx) return
    const target = duck ? profile.gain * 0.35 : profile.gain
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08)
    } catch {
      gain.gain.value = target
    }
  }, [duck, profile.gain])

  return { setting, label: profile.label }
}
