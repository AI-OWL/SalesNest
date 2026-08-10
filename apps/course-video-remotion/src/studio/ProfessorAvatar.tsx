import React from 'react';
import { Img, interpolate, staticFile, useCurrentFrame } from 'remotion';

/**
 * Fun classroom tutor — asset from public/tutor.png.
 * Subtle bob + pointer lean toward the glass board.
 */
export function ProfessorAvatar({ accent = '#22D3EE' }: { accent?: string }) {
  const frame = useCurrentFrame();
  const bob = Math.sin(frame / 24) * 5;
  const lean = Math.sin(frame / 36) * 1.8;
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' });
  const scale = interpolate(frame, [0, 16], [0.92, 1], { extrapolateRight: 'clamp' });

  return (
    <div
      style={{
        opacity,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        width: '100%',
        height: '100%',
        transform: `translateY(${bob}px) rotate(${lean}deg) scale(${scale})`,
        transformOrigin: '50% 100%',
      }}
    >
      {/* soft glow behind tutor */}
      <div
        style={{
          position: 'absolute',
          bottom: '8%',
          width: 280,
          height: 280,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${accent}33 0%, transparent 70%)`,
          filter: 'blur(8px)',
        }}
      />
      <Img
        src={staticFile('tutor.png')}
        style={{
          width: 420,
          height: 'auto',
          maxHeight: '86%',
          objectFit: 'contain',
          filter: 'drop-shadow(0 18px 40px rgba(0,0,0,0.45))',
          zIndex: 1,
        }}
      />
      <div
        style={{
          marginTop: 10,
          zIndex: 1,
          padding: '6px 16px',
          borderRadius: 999,
          background: 'rgba(15,23,42,0.75)',
          border: `1px solid ${accent}66`,
          color: '#E2E8F0',
          fontSize: 15,
          fontWeight: 700,
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          fontFamily: 'Nunito, Inter, system-ui, sans-serif',
        }}
      >
        Your tutor
      </div>
    </div>
  );
}
