import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { PHASE_LABELS, PHASES, type LessonPhase } from '../types';

const CYAN = '#22D3EE';
const AMBER = '#F59E0B';
const WHITE = '#F8FAFC';
const MUTED = '#94A3B8';

export function PhaseChrome({ phase }: { phase?: LessonPhase | null }) {
  const active = phase || 'hook';
  const idx = Math.max(0, PHASES.indexOf(active));
  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        flexWrap: 'wrap',
        marginBottom: 8,
        flexShrink: 0,
      }}
    >
      {PHASES.map((p, i) => {
        const on = i <= idx;
        const current = i === idx;
        return (
          <div
            key={p}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: current ? '4px 12px 4px 4px' : 0,
              borderRadius: 999,
              background: current ? 'rgba(34,211,238,0.12)' : 'transparent',
            }}
          >
            <div
              style={{
                width: 26,
                height: 26,
                borderRadius: 99,
                border: `2px solid ${on ? CYAN : 'rgba(148,163,184,0.3)'}`,
                background: current ? CYAN : on ? 'rgba(34,211,238,0.3)' : 'transparent',
                color: current ? '#0B0E14' : MUTED,
                fontSize: 12,
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {i + 1}
            </div>
            {current ? (
              <span style={{ color: CYAN, fontSize: 14, fontWeight: 800, letterSpacing: 0.8 }}>
                {PHASE_LABELS[p]}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Frosted digital glass board — content fills and centers. */
export function GlassBoard({
  children,
  phase,
}: {
  children: React.ReactNode;
  phase?: LessonPhase | null;
}) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 14], [0, 1], { extrapolateRight: 'clamp' });
  const y = interpolate(frame, [0, 14], [24, 0], { extrapolateRight: 'clamp' });

  return (
    <div
      style={{
        opacity,
        transform: `translateY(${y}px)`,
        flex: 1,
        minWidth: 0,
        height: '100%',
        borderRadius: 32,
        border: '2px solid rgba(34,211,238,0.35)',
        background:
          'linear-gradient(160deg, rgba(15,23,42,0.88) 0%, rgba(30,41,59,0.78) 55%, rgba(15,23,42,0.9) 100%)',
        boxShadow:
          '0 28px 90px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08), 0 0 60px rgba(34,211,238,0.08)',
        padding: '28px 40px 36px',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: 'Nunito, Inter, system-ui, sans-serif',
        position: 'relative',
      }}
    >
      <PhaseChrome phase={phase} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          color: WHITE,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        {children}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: '15%',
          bottom: '15%',
          width: 4,
          borderRadius: 4,
          background: `linear-gradient(180deg, transparent, ${CYAN}, ${AMBER}, transparent)`,
          opacity: 0.7,
        }}
      />
    </div>
  );
}

export { CYAN, AMBER, WHITE, MUTED };
