import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import type { SceneVisual, WordTimestamp } from '../types';

const BG = '#0B1220';
const FG = '#F8FAFC';
const MUTED = '#94A3B8';

function Captions({
  words,
  accent,
}: {
  words?: WordTimestamp[];
  accent: string;
}) {
  const frame = useCurrentFrame();
  const t = frame / 30;
  if (!words?.length) return null;
  const current = words.find((w) => t >= w.start && t <= w.end);
  if (!current) return null;
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 48,
        left: 80,
        right: 80,
        textAlign: 'center',
        fontSize: 28,
        fontWeight: 600,
        color: FG,
        textShadow: '0 2px 12px rgba(0,0,0,0.6)',
      }}
    >
      <span style={{ background: `${accent}CC`, padding: '6px 14px', borderRadius: 8 }}>
        {current.word}
      </span>
    </div>
  );
}

function Shell({
  children,
  accent,
  words,
}: {
  children: React.ReactNode;
  accent: string;
  words?: WordTimestamp[];
}) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: BG, fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          background: accent,
        }}
      />
      <AbsoluteFill style={{ opacity, padding: 72 }}>{children}</AbsoluteFill>
      <Captions words={words} accent={accent} />
    </AbsoluteFill>
  );
}

export function SceneView({
  visuals,
  accent,
  words,
}: {
  visuals: SceneVisual;
  accent: string;
  words?: WordTimestamp[];
}) {
  switch (visuals.kind) {
    case 'title':
      return (
        <Shell accent={accent} words={words}>
          {visuals.badge ? (
            <div style={{ color: accent, fontSize: 18, fontWeight: 700, letterSpacing: 2, marginBottom: 16 }}>
              {visuals.badge.toUpperCase()}
            </div>
          ) : null}
          <h1 style={{ color: FG, fontSize: 64, margin: 0, lineHeight: 1.1 }}>{visuals.headline}</h1>
          {visuals.subhead ? (
            <p style={{ color: MUTED, fontSize: 28, marginTop: 20 }}>{visuals.subhead}</p>
          ) : null}
        </Shell>
      );
    case 'bullets':
      return (
        <Shell accent={accent} words={words}>
          <h2 style={{ color: FG, fontSize: 42, margin: '0 0 28px' }}>{visuals.headline}</h2>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {visuals.bullets.map((b, i) => (
              <li key={i} style={{ color: FG, fontSize: 28, marginBottom: 16, displayItems: 'center', gap: 14, display: 'flex' }}>
                <span style={{ width: 10, height: 10, borderRadius: 99, background: accent, flexShrink: 0 }} />
                {b}
              </li>
            ))}
          </ul>
        </Shell>
      );
    case 'quote':
      return (
        <Shell accent={accent} words={words}>
          <blockquote style={{ color: FG, fontSize: 40, margin: 0, lineHeight: 1.35, fontWeight: 500 }}>
            “{visuals.quote}”
          </blockquote>
          {visuals.attribution ? (
            <p style={{ color: MUTED, fontSize: 22, marginTop: 24 }}>— {visuals.attribution}</p>
          ) : null}
        </Shell>
      );
    case 'key_stat':
      return (
        <Shell accent={accent} words={words}>
          <div style={{ color: accent, fontSize: 96, fontWeight: 800, lineHeight: 1 }}>{visuals.stat}</div>
          <div style={{ color: FG, fontSize: 36, marginTop: 16 }}>{visuals.label}</div>
          {visuals.context ? (
            <p style={{ color: MUTED, fontSize: 22, marginTop: 16 }}>{visuals.context}</p>
          ) : null}
        </Shell>
      );
    case 'comparison':
      return (
        <Shell accent={accent} words={words}>
          <h2 style={{ color: FG, fontSize: 36, marginBottom: 28 }}>{visuals.headline}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
            <div style={{ background: '#111827', borderRadius: 16, padding: 24 }}>
              <div style={{ color: accent, fontWeight: 700, marginBottom: 12 }}>{visuals.left_label}</div>
              {visuals.left_points.map((p, i) => (
                <div key={i} style={{ color: FG, fontSize: 22, marginBottom: 8 }}>
                  • {p}
                </div>
              ))}
            </div>
            <div style={{ background: '#111827', borderRadius: 16, padding: 24 }}>
              <div style={{ color: MUTED, fontWeight: 700, marginBottom: 12 }}>{visuals.right_label}</div>
              {visuals.right_points.map((p, i) => (
                <div key={i} style={{ color: FG, fontSize: 22, marginBottom: 8 }}>
                  • {p}
                </div>
              ))}
            </div>
          </div>
        </Shell>
      );
    case 'diagram':
      return (
        <Shell accent={accent} words={words}>
          <h2 style={{ color: FG, fontSize: 36, marginBottom: 32 }}>{visuals.headline}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            {visuals.nodes.map((n) => (
              <div
                key={n.id}
                style={{
                  border: `2px solid ${accent}`,
                  borderRadius: 12,
                  padding: '14px 20px',
                  color: FG,
                  fontSize: 22,
                }}
              >
                {n.label}
              </div>
            ))}
          </div>
        </Shell>
      );
    case 'recap':
      return (
        <Shell accent={accent} words={words}>
          <h2 style={{ color: FG, fontSize: 42, marginBottom: 28 }}>{visuals.headline}</h2>
          <ol style={{ margin: 0, paddingLeft: 28, color: FG, fontSize: 28, lineHeight: 1.6 }}>
            {visuals.takeaways.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </Shell>
      );
    default:
      return <AbsoluteFill style={{ backgroundColor: BG }} />;
  }
}
