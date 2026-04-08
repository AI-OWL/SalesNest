"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ArenaCallScreen } from "../screenFlowTypes";

export interface ArenaCallProps {
  screen: ArenaCallScreen;
  onComplete: () => void;
}

const STAGE_CONFIG: Record<number, { accentVar: string; label: string }> = {
  0: { accentVar: "var(--hatch-flow-accent)", label: "OPENING" },
  1: { accentVar: "var(--hatch-flow-highlight)", label: "DISCOVERY" },
  2: { accentVar: "var(--warning)", label: "OBJECTIONS" },
  3: { accentVar: "var(--success)", label: "CLOSING" },
};

function hslVar(cssVar: string) {
  return `hsl(${cssVar})`;
}



function SoundRing({ speaking, colorVar }: { speaking: boolean; colorVar: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute rounded-full border-2"
          style={{
            borderColor: speaking ? `hsl(${colorVar} / ${0.4 - i * 0.1})` : "transparent",
            width: 110 + i * 35,
            height: 110 + i * 35,
          }}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={
            speaking
              ? {
                  scale: [0.8, 1.25, 1],
                  opacity: [0.3, 0.1, 0.25],
                  transition: { duration: 1.5, repeat: Infinity, delay: i * 0.3 },
                }
              : { scale: 0.8, opacity: 0 }
          }
        />
      ))}
    </div>
  );
}

function Waveform({ speaking, colorVar, bars = 24 }: { speaking: boolean; colorVar: string; bars?: number }) {
  const [heights, setHeights] = useState<number[]>(Array(bars).fill(4));

  useEffect(() => {
    if (!speaking) {
      setHeights(Array(bars).fill(4));
      return;
    }
    const iv = setInterval(() => {
      setHeights(
        Array(bars).fill(0).map((_, i) => {
          const center = bars / 2;
          const envelope = 1 - (Math.abs(i - center) / center) * 0.5;
          return Math.max(4, Math.round((0.3 + Math.random() * 0.7) * 45 * envelope));
        })
      );
    }, 100);
    return () => clearInterval(iv);
  }, [speaking, bars]);

  return (
    <div className="flex items-center justify-center gap-1 h-12">
      {heights.map((h, i) => (
        <motion.div
          key={i}
          className="w-1.5 rounded-full"
          style={{
            height: speaking ? h : 4,
            background: speaking ? hslVar(colorVar) : "hsl(var(--muted-foreground) / 0.2)",
          }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
        />
      ))}
    </div>
  );
}

const DEFAULT_TIME_LIMIT_SECONDS = 60;

export function ArenaCall({ screen, onComplete }: ArenaCallProps) {
  const { stageTitle, prospectName, prospectSubtitle, timeLimitSeconds = DEFAULT_TIME_LIMIT_SECONDS } = screen.payload;
  const stageIndex = ["opening", "discovery", "objections", "closing"].findIndex((s) =>
    stageTitle?.toLowerCase().includes(s)
  );
  const stage = STAGE_CONFIG[Math.max(0, stageIndex)];
  const name = prospectName ?? "Prospect";
  const subtitle = prospectSubtitle ?? "";
  
  const [elapsed, setElapsed] = useState(0);
  const [prospectSpeaking, setProspectSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [callEnded, setCallEnded] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const remaining = Math.max(0, timeLimitSeconds - elapsed);

  const stopAll = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (simRef.current) clearTimeout(simRef.current);
  };

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        if (next >= timeLimitSeconds) {
          const id = timerRef.current;
          if (id) {
            clearInterval(id);
            timerRef.current = null;
          }
          return timeLimitSeconds;
        }
        return next;
      });
    }, 1000);
    const cycle = () => {
      const pDur = 2000 + Math.random() * 3000;
      const uDur = 1500 + Math.random() * 2500;
      const gap = 500;
      setProspectSpeaking(true);
      simRef.current = setTimeout(() => {
        setProspectSpeaking(false);
        simRef.current = setTimeout(() => {
          setUserSpeaking(true);
          simRef.current = setTimeout(() => {
            setUserSpeaking(false);
            simRef.current = setTimeout(cycle, gap);
          }, uDur);
        }, gap);
      }, pDur);
    };
    cycle();
    return () => stopAll();
  }, [timeLimitSeconds]);

  useEffect(() => {
    if (!callEnded) return;
    const t = setTimeout(() => onComplete(), 1800);
    return () => clearTimeout(t);
  }, [callEnded, onComplete]);

  const stageAccentVar = stage.accentVar;
  const m = String(Math.floor(remaining / 60)).padStart(2, "0");
  const s = String(remaining % 60).padStart(2, "0");

  return (
    <motion.div
      className="relative flex flex-col min-h-[85vh] w-full overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {/* Immersive ambient background — matches brief/mentor */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 90% 70% at 50% 100%, hsl(var(--hatch-flow-accent) / 0.05) 0%, transparent 55%),
            radial-gradient(ellipse 60% 50% at 50% 20%, hsl(var(--hatch-flow-accent) / 0.03) 0%, transparent 45%),
            hsl(var(--background))
          `,
        }}
      />
      {callEnded && (
        <motion.div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-background/90 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
        >
          <PhoneOff className="w-14 h-14 text-muted-foreground mb-4" />
          <p className="text-xl font-semibold text-foreground">Call ended</p>
          <p className="text-sm text-muted-foreground mt-1">Click continue to talk to your mentor...</p>
        </motion.div>
      )}

      {/* ── CENTRAL HUB ── */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-4 relative z-10">
        
        {/* Visualizer Orb */}
        <div className="relative w-48 h-48 flex items-center justify-center mb-10">
          <SoundRing speaking={prospectSpeaking} colorVar={stageAccentVar} />
          
          <motion.div
            className="relative z-10 w-32 h-32 rounded-full flex items-center justify-center text-4xl font-black text-foreground bg-card/90 backdrop-blur-sm border border-border/80 shadow-xl"
            animate={prospectSpeaking ? { scale: [1, 1.05, 1] } : {}}
            transition={{ duration: 0.5, repeat: Infinity }}
          >
            {name.charAt(0).toUpperCase()}
          </motion.div>
        </div>

        {/* Prospect Meta */}
        <div className="text-center space-y-1 mb-8">
            <h2 className="text-2xl font-black tracking-tight text-foreground">{name}</h2>
            {subtitle && (
              <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                {subtitle}
              </p>
            )}
            <div className="pt-4">
                <Waveform speaking={prospectSpeaking} colorVar={stageAccentVar} bars={32} />
            </div>
            <p className={cn(
                "text-[10px] font-black tracking-[0.2em] uppercase pt-4 transition-colors",
                prospectSpeaking ? "text-hatchFlow-accent" : "text-muted-foreground"
            )}>
                {prospectSpeaking ? `${name} is speaking...` : "Signal Active"}
            </p>
        </div>
      </div>

      {/* ── USER HUB (floating on page background) ── */}
      <div className="relative z-10 pb-12 pt-8 px-8">
        <div className="flex flex-col items-center space-y-6">
            <div className="w-full max-w-[140px]">
                <Waveform speaking={userSpeaking} colorVar="var(--hatch-flow-highlight)" bars={20} />
            </div>

            <div className="flex items-center justify-between w-full max-w-[320px]">
                <div className="flex flex-col items-center gap-2">
                    <button className="w-14 h-14 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground hover:bg-muted/80 transition-colors">
                        {userSpeaking ? <Mic className="w-5 h-5 text-hatchFlow-accent" /> : <MicOff className="w-5 h-5" />}
                    </button>
                    <span className="text-[9px] font-black tracking-widest text-muted-foreground uppercase">Mute</span>
                </div>

                <div className="flex flex-col items-center">
                    <span className="text-xl font-black tabular-nums tracking-tighter text-foreground">{m}:{s}</span>
                    <span className="text-[9px] font-black tracking-widest text-success uppercase">Live Session</span>
                </div>

                <div className="flex flex-col items-center gap-2">
                    <motion.button
                        whileTap={{ scale: 0.9 }}
                        onClick={() => { stopAll(); setCallEnded(true); }}
                        className="w-16 h-16 rounded-full bg-destructive flex items-center justify-center text-destructive-foreground shadow-[0_0_20px_hsl(var(--destructive)/0.3)]"
                    >
                        <PhoneOff className="w-7 h-7" />
                    </motion.button>
                    <span className="text-[9px] font-black tracking-widest text-destructive uppercase">Exit</span>
                </div>
            </div>
        </div>
      </div>

      <style jsx global>{`
        @keyframes subtle-float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
      `}</style>
    </motion.div>
  );
}