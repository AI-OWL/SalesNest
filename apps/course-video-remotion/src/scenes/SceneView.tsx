import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { StudioBackground } from '../studio/StudioBackground';
import type { LessonPhase, SceneVisual, WordTimestamp } from '../types';

const CYAN = '#22D3EE';
const AMBER = '#F59E0B';
const WHITE = '#F8FAFC';
const MUTED = '#94A3B8';
const ROSE = '#FB7185';

function Captions({ words }: { words?: WordTimestamp[] }) {
  const frame = useCurrentFrame();
  const t = frame / 30;
  if (!words?.length) return null;
  const current = words.find((w) => t >= w.start && t <= w.end);
  if (!current) return null;
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 44,
        left: '8%',
        right: '8%',
        textAlign: 'center',
        fontSize: 30,
        fontWeight: 700,
        zIndex: 40,
        fontFamily: 'Nunito, system-ui, sans-serif',
      }}
    >
      <span
        style={{
          background: 'rgba(15,23,42,0.9)',
          color: WHITE,
          padding: '12px 26px',
          borderRadius: 14,
          border: `1px solid ${CYAN}66`,
          boxShadow: '0 10px 32px rgba(0,0,0,0.35)',
        }}
      >
        {current.word}
      </span>
    </div>
  );
}

const TEXT_WRAP: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  alignSelf: 'center',
  marginLeft: 'auto',
  marginRight: 'auto',
  boxSizing: 'border-box',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  wordBreak: 'break-word',
};

const COLUMN: React.CSSProperties = {
  ...TEXT_WRAP,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
};

function fitHeadlineSize(text: string, base: number): number {
  const n = (text || '').trim().length;
  if (n > 96) return Math.round(base * 0.55);
  if (n > 72) return Math.round(base * 0.64);
  if (n > 52) return Math.round(base * 0.74);
  if (n > 36) return Math.round(base * 0.86);
  return base;
}

/** Lesson titles are often 60–90 chars. Keep them inside the 1920 frame. */
function Headline({
  text,
  baseSize,
  as: Tag = 'h2',
  style,
}: {
  text: string;
  baseSize: number;
  as?: 'h1' | 'h2' | 'p' | 'div';
  style?: React.CSSProperties;
}) {
  return (
    <Tag
      style={{
        ...TEXT_WRAP,
        margin: 0,
        fontSize: fitHeadlineSize(text, baseSize),
        fontWeight: 900,
        lineHeight: 1.2,
        textAlign: 'center',
        overflow: 'hidden',
        paddingLeft: 8,
        paddingRight: 8,
        ...style,
      }}
    >
      {text}
    </Tag>
  );
}

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <AbsoluteFill
      style={{
        padding: '84px 88px 96px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        fontFamily: 'Nunito, system-ui, sans-serif',
        color: WHITE,
        width: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {children}
    </AbsoluteFill>
  );
}

function enterStyle(frame: number, fps: number, delay = 0) {
  const s = spring({ frame: frame - delay, fps, config: { damping: 16, stiffness: 120 } });
  return {
    opacity: interpolate(s, [0, 1], [0, 1]),
    transform: `translateY(${interpolate(s, [0, 1], [36, 0])}px) scale(${interpolate(s, [0, 1], [0.92, 1])})`,
  };
}

function CartoonFace({
  role,
  accent,
  scale = 1.15,
}: {
  role: string;
  accent: string;
  scale?: number;
}) {
  const isBuyer = role === 'buyer' || role === 'manager';
  return (
    <div style={{ transform: `scale(${scale})`, width: 104, height: 118, position: 'relative' }}>
      <div
        style={{
          width: 92,
          height: 92,
          borderRadius: '50%',
          background: isBuyer ? '#FDE68A' : '#BAE6FD',
          border: `3px solid ${accent}`,
          boxShadow: `0 8px 24px ${accent}44`,
          margin: '0 auto',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', left: 24, top: 36, width: 11, height: 11, borderRadius: 99, background: '#0F172A' }} />
        <div style={{ position: 'absolute', right: 24, top: 36, width: 11, height: 11, borderRadius: 99, background: '#0F172A' }} />
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 24,
            width: 30,
            height: 15,
            marginLeft: -15,
            borderBottom: '3px solid #0F172A',
            borderRadius: '0 0 20px 20px',
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: '50%',
          marginLeft: -38,
          width: 76,
          height: 30,
          borderRadius: 16,
          background: isBuyer ? '#334155' : accent,
        }}
      />
    </div>
  );
}

function PhasePill({ phase }: { phase?: LessonPhase | null }) {
  if (!phase) return null;
  const labels: Record<string, string> = {
    hook: 'Hook',
    model: 'Model',
    deep_dive: 'Deep dive',
    application: 'Practice',
    synthesis: 'Wrap up',
  };
  return (
    <div
      style={{
        position: 'absolute',
        top: 36,
        left: 48,
        padding: '10px 18px',
        borderRadius: 999,
        background: 'rgba(15,23,42,0.75)',
        border: `1px solid ${CYAN}55`,
        color: CYAN,
        fontSize: 18,
        fontWeight: 800,
        letterSpacing: 1.1,
        textTransform: 'uppercase',
        zIndex: 20,
        fontFamily: 'Nunito, system-ui, sans-serif',
      }}
    >
      {labels[phase] || phase}
    </div>
  );
}

function SceneContent({ visuals }: { visuals: SceneVisual }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const titleEnter = enterStyle(frame, fps, 0);

  switch (visuals.kind) {
    case 'title':
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, maxWidth: 1180 }}>
            {visuals.badge ? (
              <div
                style={{
                  display: 'inline-block',
                  color: '#0B0E14',
                  background: CYAN,
                  fontSize: 22,
                  fontWeight: 900,
                  letterSpacing: 1.6,
                  marginBottom: 28,
                  padding: '10px 22px',
                  borderRadius: 999,
                }}
              >
                {visuals.badge.toUpperCase()}
              </div>
            ) : null}
            <Headline
              as="h1"
              text={visuals.headline}
              baseSize={72}
              style={{ letterSpacing: -0.5, textShadow: '0 12px 48px rgba(0,0,0,0.35)' }}
            />
            {visuals.subhead ? (
              <p
                style={{
                  margin: '30px auto 0',
                  maxWidth: 860,
                  fontSize: 32,
                  color: MUTED,
                  lineHeight: 1.4,
                  fontWeight: 600,
                }}
              >
                {visuals.subhead}
              </p>
            ) : null}
          </div>
        </Stage>
      );

    case 'bullets': {
      const n = Math.max(1, visuals.bullets.length);
      const hold = Math.max(fps * 2, Math.floor(fps * 3.2));
      const active = Math.min(n - 1, Math.floor(frame / hold));
      const line = visuals.bullets[active] || visuals.bullets[0];
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, maxWidth: 1120 }}>
            <Headline
              as="p"
              text={visuals.headline.toUpperCase()}
              baseSize={24}
              style={{ color: MUTED, fontWeight: 800, letterSpacing: 1.2 }}
            />
            <div
              style={{
                ...enterStyle(frame, fps, 4),
                width: '100%',
                boxSizing: 'border-box',
                marginTop: 36,
                padding: '52px 56px',
                borderRadius: 32,
                textAlign: 'center',
                transformOrigin: '50% 50%',
                background: 'linear-gradient(145deg, rgba(34,211,238,0.16), rgba(15,23,42,0.55))',
                border: `2px solid ${AMBER}88`,
                boxShadow: '0 24px 80px rgba(0,0,0,0.35)',
              }}
            >
              <div style={{ color: AMBER, fontSize: 22, fontWeight: 900, marginBottom: 18 }}>
                IDEA {active + 1} / {n}
              </div>
              <div
                style={{
                  ...TEXT_WRAP,
                  fontSize: fitHeadlineSize(line, 46),
                  fontWeight: 800,
                  lineHeight: 1.28,
                  textAlign: 'center',
                }}
              >
                {line}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 30 }}>
              {visuals.bullets.map((_, i) => (
                <div
                  key={i}
                  style={{
                    width: i === active ? 32 : 12,
                    height: 12,
                    borderRadius: 99,
                    background: i === active ? CYAN : 'rgba(148,163,184,0.35)',
                  }}
                />
              ))}
            </div>
          </div>
        </Stage>
      );
    }

    case 'diagram':
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, marginBottom: 44, maxWidth: 1180 }}>
            <Headline text={visuals.headline} baseSize={48} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, alignItems: 'center', justifyContent: 'center' }}>
            {visuals.nodes.map((n, i) => {
              const s = spring({ frame: frame - i * 8, fps, config: { damping: 13 } });
              return (
                <React.Fragment key={n.id}>
                  {i > 0 ? (
                    <span
                      style={{
                        color: CYAN,
                        fontSize: 44,
                        fontWeight: 900,
                        opacity: s,
                        transform: `translateX(${interpolate(s, [0, 1], [-12, 0])}px)`,
                      }}
                    >
                      →
                    </span>
                  ) : null}
                  <div
                    style={{
                      transform: `scale(${interpolate(s, [0, 1], [0.6, 1])})`,
                      opacity: s,
                      minWidth: 200,
                      padding: '32px 36px',
                      borderRadius: 24,
                      textAlign: 'center',
                      fontSize: 30,
                      fontWeight: 800,
                      background:
                        i === 0
                          ? 'linear-gradient(160deg, rgba(245,158,11,0.28), rgba(15,23,42,0.7))'
                          : 'linear-gradient(160deg, rgba(34,211,238,0.22), rgba(15,23,42,0.7))',
                      border: `2.5px solid ${i === 0 ? AMBER : CYAN}`,
                      boxShadow: `0 16px 48px ${i === 0 ? 'rgba(245,158,11,0.25)' : 'rgba(34,211,238,0.2)'}`,
                    }}
                  >
                    {n.label}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </Stage>
      );

    case 'quote':
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, maxWidth: 1080 }}>
            <div style={{ fontSize: 110, color: CYAN, lineHeight: 0.55, marginBottom: 16, opacity: 0.45 }}>"</div>
            <blockquote
              style={{
                ...TEXT_WRAP,
                margin: 0,
                fontSize: fitHeadlineSize(visuals.quote, 48),
                fontWeight: 800,
                lineHeight: 1.28,
              }}
            >
              {visuals.quote}
            </blockquote>
            {visuals.attribution ? (
              <p style={{ marginTop: 30, color: AMBER, fontSize: 26, fontWeight: 800 }}>
                {visuals.attribution}
              </p>
            ) : null}
          </div>
        </Stage>
      );

    case 'key_stat': {
      const pop = spring({ frame, fps, config: { damping: 12, stiffness: 100 } });
      return (
        <Stage>
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                color: AMBER,
                fontSize: 120,
                fontWeight: 900,
                lineHeight: 1,
                transform: `scale(${interpolate(pop, [0, 1], [0.5, 1])})`,
                textShadow: '0 0 60px rgba(245,158,11,0.45)',
              }}
            >
              {visuals.stat}
            </div>
            <Headline
              as="div"
              text={visuals.label}
              baseSize={44}
              style={{ marginTop: 24, ...enterStyle(frame, fps, 8) }}
            />
            {visuals.context ? (
              <p
                style={{
                  ...enterStyle(frame, fps, 14),
                  color: MUTED,
                  fontSize: 28,
                  marginTop: 20,
                  maxWidth: 820,
                  marginLeft: 'auto',
                  marginRight: 'auto',
                  fontWeight: 600,
                  lineHeight: 1.4,
                }}
              >
                {visuals.context}
              </p>
            ) : null}
          </div>
        </Stage>
      );
    }

    case 'comparison':
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, marginBottom: 32, maxWidth: 1180 }}>
            <Headline text={visuals.headline} baseSize={44} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, width: '100%', maxWidth: 1240, alignSelf: 'center' }}>
            <div
              style={{
                ...enterStyle(frame, fps, 4),
                padding: '36px 32px',
                borderRadius: 28,
                background: 'linear-gradient(160deg, rgba(251,113,133,0.18), rgba(15,23,42,0.65))',
                border: `2px solid ${ROSE}`,
              }}
            >
              <div style={{ color: ROSE, fontWeight: 900, marginBottom: 18, fontSize: 26 }}>✗ {visuals.left_label}</div>
              {visuals.left_points.map((p, i) => (
                <div key={i} style={{ fontSize: 28, marginBottom: 14, fontWeight: 600, lineHeight: 1.35 }}>
                  {p}
                </div>
              ))}
            </div>
            <div
              style={{
                ...enterStyle(frame, fps, 12),
                padding: '36px 32px',
                borderRadius: 28,
                background: 'linear-gradient(160deg, rgba(34,211,238,0.18), rgba(15,23,42,0.65))',
                border: `2px solid ${CYAN}`,
              }}
            >
              <div style={{ color: CYAN, fontWeight: 900, marginBottom: 18, fontSize: 26 }}>✓ {visuals.right_label}</div>
              {visuals.right_points.map((p, i) => (
                <div key={i} style={{ fontSize: 28, marginBottom: 14, fontWeight: 600, lineHeight: 1.35 }}>
                  {p}
                </div>
              ))}
            </div>
          </div>
        </Stage>
      );

    case 'recap':
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, marginBottom: 32, maxWidth: 1100 }}>
            <Headline text={visuals.headline} baseSize={48} />
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
              width: '100%',
              maxWidth: 1040,
              minWidth: 0,
              alignSelf: 'center',
            }}
          >
            {visuals.takeaways.map((t, i) => (
              <div
                key={i}
                style={{
                  ...enterStyle(frame, fps, 6 + i * 6),
                  display: 'flex',
                  gap: 20,
                  alignItems: 'flex-start',
                  padding: '24px 28px',
                  borderRadius: 22,
                  background: 'rgba(34,211,238,0.1)',
                  border: '1.5px solid rgba(34,211,238,0.35)',
                }}
              >
                <span
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 999,
                    background: CYAN,
                    color: '#0B0E14',
                    fontWeight: 900,
                    fontSize: 22,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ ...TEXT_WRAP, fontSize: 32, fontWeight: 700, lineHeight: 1.3 }}>{t}</span>
              </div>
            ))}
          </div>
        </Stage>
      );

    case 'role_play': {
      const leftIn = enterStyle(frame, fps, 4);
      const rightIn = enterStyle(frame, fps, 14);
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, marginBottom: 22 }}>
            <div
              style={{
                display: 'inline-block',
                color: '#0B0E14',
                background: AMBER,
                fontSize: 18,
                fontWeight: 900,
                letterSpacing: 1.2,
                padding: '8px 18px',
                borderRadius: 999,
                marginBottom: 14,
              }}
            >
              ROLE PLAY: {visuals.setting.toUpperCase()}
            </div>
            {visuals.beat ? <Headline text={visuals.beat} baseSize={38} /> : null}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              gap: 28,
              width: '100%',
              maxWidth: 1240,
              alignItems: 'center',
            }}
          >
            <div style={{ ...leftIn, textAlign: 'center' }}>
              <CartoonFace role={visuals.left.role} accent={CYAN} />
              <div style={{ color: CYAN, fontWeight: 900, marginTop: 12, fontSize: 18 }}>
                {visuals.left.name}, {visuals.left.role}
              </div>
              <div
                style={{
                  marginTop: 16,
                  padding: '26px 24px',
                  borderRadius: 22,
                  background: 'rgba(34,211,238,0.12)',
                  border: `2px solid ${CYAN}66`,
                  fontSize: 28,
                  fontWeight: 700,
                  lineHeight: 1.35,
                  textAlign: 'left',
                }}
              >
                “{visuals.left.line}”
              </div>
            </div>
            <div style={{ fontSize: 40, fontWeight: 900, color: MUTED, opacity: 0.75 }}>VS</div>
            <div style={{ ...rightIn, textAlign: 'center' }}>
              <CartoonFace role={visuals.right.role} accent={AMBER} />
              <div style={{ color: AMBER, fontWeight: 900, marginTop: 12, fontSize: 18 }}>
                {visuals.right.name}, {visuals.right.role}
              </div>
              <div
                style={{
                  marginTop: 16,
                  padding: '26px 24px',
                  borderRadius: 22,
                  background: 'rgba(245,158,11,0.12)',
                  border: `2px solid ${AMBER}66`,
                  fontSize: 28,
                  fontWeight: 700,
                  lineHeight: 1.35,
                  textAlign: 'left',
                }}
              >
                “{visuals.right.line}”
              </div>
            </div>
          </div>
        </Stage>
      );
    }

    case 'glimpse':
      return (
        <Stage>
          <div style={{ ...titleEnter, ...COLUMN, maxWidth: 1040 }}>
            <div
              style={{
                display: 'inline-block',
                color: '#0B0E14',
                background: AMBER,
                fontSize: 18,
                fontWeight: 900,
                letterSpacing: 1.3,
                padding: '8px 18px',
                borderRadius: 999,
                marginBottom: 18,
              }}
            >
              PROBLEM TO INSIGHT
            </div>
            <Headline text={visuals.headline} baseSize={46} style={{ marginBottom: 30 }} />
            <div
              style={{
                ...enterStyle(frame, fps, 8),
                position: 'relative',
                padding: '44px 48px',
                borderRadius: 32,
                background: 'linear-gradient(160deg, rgba(245,158,11,0.2), rgba(15,23,42,0.7))',
                border: `2px solid ${AMBER}88`,
                fontSize: 36,
                fontWeight: 700,
                lineHeight: 1.35,
              }}
            >
              {visuals.thought}
            </div>
            {visuals.action ? (
              <p style={{ marginTop: 26, color: MUTED, fontSize: 26, fontWeight: 600 }}>{visuals.action}</p>
            ) : null}
          </div>
        </Stage>
      );

    default:
      return null;
  }
}

export function SceneView({
  visuals,
  accent,
  words,
  phase,
}: {
  visuals: SceneVisual;
  accent: string;
  words?: WordTimestamp[];
  phase?: LessonPhase | null;
}) {
  return (
    <AbsoluteFill>
      <StudioBackground accent={accent || CYAN} />
      <PhasePill phase={phase} />
      <SceneContent visuals={visuals} />
      <Captions words={words} />
    </AbsoluteFill>
  );
}
