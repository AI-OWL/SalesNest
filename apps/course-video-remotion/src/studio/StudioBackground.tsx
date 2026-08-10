import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';

/** Full-bleed cinematic backdrop — no classroom, no board. */
export function StudioBackground({ accent = '#22D3EE' }: { accent?: string }) {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 300], [0, 40], { extrapolateRight: 'extend' });
  const pulse = 0.35 + Math.sin(frame / 28) * 0.08;

  return (
    <AbsoluteFill
      style={{
        background:
          'radial-gradient(ellipse at 50% 0%, #1a2740 0%, #0c1220 48%, #070a10 100%)',
      }}
    >
      {/* Soft moving ambient orbs */}
      <div
        style={{
          position: 'absolute',
          width: 720,
          height: 720,
          left: `calc(8% + ${drift * 0.4}px)`,
          top: '-12%',
          borderRadius: '50%',
          background: `radial-gradient(circle, ${accent}${Math.round(pulse * 40)
            .toString(16)
            .padStart(2, '0')} 0%, transparent 68%)`,
          filter: 'blur(4px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 520,
          height: 520,
          right: `calc(4% + ${drift * 0.25}px)`,
          bottom: '-18%',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(245,158,11,0.14) 0%, transparent 70%)',
        }}
      />
      {/* Subtle grid for depth */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.07,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
          backgroundSize: '80px 80px',
          maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 75%)',
        }}
      />
    </AbsoluteFill>
  );
}
