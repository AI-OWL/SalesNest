'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, User, Play, Pause, RotateCcw, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RoleplayBlock } from '../../types';

interface RoleplayCardProps {
  block: RoleplayBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

/** Connection line between You and Prospect: single, muted, professional. */
function Waveform({ active, darkMode }: { active: boolean; darkMode: boolean }) {
  const width = 200;
  const height = 40;
  const amp = 4;
  const steps = 60;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const x = t * width;
    const y = height / 2 + amp * Math.sin(t * Math.PI * 2);
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="flex-1 min-w-0 flex items-center justify-center px-2" style={{ height }}>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="overflow-visible"
      >
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={darkMode ? 'text-white/25' : 'text-border'}
        />
      </svg>
    </div>
  );
}

export function RoleplayCard({ block, isCompleted, onMarkComplete, darkMode = false }: RoleplayCardProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [hasRecorded, setHasRecorded] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const {
    scenario,
    prospectRole: contentProspectRole,
    prospectFirstLine,
    coachingHints,
    timeLimit: contentTimeLimit,
  } = block.content;
  const yourRole = 'Sales rep';
  const prospectRole = contentProspectRole ?? 'Prospect';
  const prospectPrompt = prospectFirstLine ?? scenario;
  const timeLimit = contentTimeLimit ?? 30;
  const secondsLeft = Math.max(0, timeLimit - recordingTime);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
      mediaRecorder.onstop = () => {
        setAudioBlob(new Blob(chunks, { type: 'audio/webm' }));
        setHasRecorded(true);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          if (prev >= timeLimit) {
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Please allow microphone access to record your response');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const playRecording = () => {
    if (audioBlob && !isPlaying) {
      const audio = new Audio(URL.createObjectURL(audioBlob));
      audioRef.current = audio;
      audio.play();
      setIsPlaying(true);
      audio.onended = () => setIsPlaying(false);
    } else if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
    }
  };

  const resetRecording = () => {
    setHasRecorded(false);
    setAudioBlob(null);
    setRecordingTime(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsPlaying(false);
  };

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border backdrop-blur-xl',
        darkMode
          ? 'bg-[hsl(220_30%_10%_/_0.65)] border-teal-400/20 shadow-xl'
          : 'bg-card/80 border-border shadow-lg'
      )}
    >
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        {/* Tag */}
        <div
          className={cn(
            'inline-flex items-center px-3 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider mb-4',
            darkMode
              ? 'border-primary/60 text-primary-foreground shadow-[0_0_10px_hsl(var(--primary)/0.25)]'
              : 'border-primary/40 text-primary'
          )}
        >
          Roleplay Card
        </div>

        {/* Title */}
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-6">{block.title}</h1>

        {/* Participants + waveform */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex flex-col items-center shrink-0">
            <div
              className={cn(
                'w-14 h-14 rounded-full border-2 flex items-center justify-center',
                darkMode
                  ? 'bg-primary/20 border-primary text-primary shadow-[0_0_12px_hsl(var(--primary)/0.35)]'
                  : 'bg-primary/10 border-primary text-primary'
              )}
            >
              <Mic className="w-6 h-6" />
            </div>
            <p className="font-bold text-foreground mt-2">You</p>
            <p className="text-sm text-muted-foreground">{yourRole}</p>
          </div>

          <div className="flex-1 min-w-0 flex justify-center">
            <Waveform active={isRecording} darkMode={darkMode} />
          </div>

          <div className="flex flex-col items-center shrink-0">
            <div
              className={cn(
                'w-14 h-14 rounded-full border-2 flex items-center justify-center',
                darkMode
                  ? 'bg-primary/20 border-primary text-primary shadow-[0_0_12px_hsl(var(--primary)/0.35)]'
                  : 'bg-primary/10 border-primary text-primary'
              )}
            >
              <User className="w-6 h-6" />
            </div>
            <p className="font-bold text-foreground mt-2">Prospect</p>
            <p className="text-sm text-muted-foreground">{prospectRole}</p>
          </div>
        </div>

        {/* Scenario block — nested navy glass */}
        <div
          className={cn(
            'rounded-xl border backdrop-blur-sm p-5 mb-5',
            darkMode
              ? 'bg-[hsl(220_30%_12%_/_0.6)] border-white/10'
              : 'bg-muted/30 border-border'
          )}
        >
          <p className="text-sm font-semibold text-primary mb-2">Scenario:</p>
          <p className="text-foreground leading-relaxed mb-4">{prospectPrompt}</p>
          <div
            className={cn(
              'flex items-center gap-2 py-3 px-4 rounded-lg border-2',
              darkMode
                ? 'border-primary/50 bg-primary/5 shadow-[0_0_8px_hsl(var(--primary)/0.2)]'
                : 'border-primary/30 bg-muted/20'
            )}
          >
            <Mic className="w-4 h-4 text-primary shrink-0" />
            <span className="text-sm text-muted-foreground">Your turn — how do you respond?</span>
          </div>
        </div>

        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-5 py-3 px-4 rounded-xl bg-destructive/15 border border-destructive/40 text-destructive font-medium text-sm"
            >
              Recording… {recordingTime}s / {timeLimit}s
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {hasRecorded && !isRecording && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-5 py-4 px-5 rounded-xl bg-success/15 border border-success/40 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-success flex items-center justify-center text-success-foreground">
                  <Check className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-semibold text-success">Recording complete</p>
                  <p className="text-sm text-muted-foreground">{recordingTime}s recorded</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={playRecording}
                  className="px-4 py-2 rounded-lg font-semibold bg-success text-success-foreground hover:opacity-90 flex items-center gap-2"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={resetRecording}
                  className="px-4 py-2 rounded-lg font-semibold bg-muted text-muted-foreground hover:bg-muted/80 flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Retry
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* CTA: Start speaking — solid red, strong red glow */}
        <div className="mb-6">
          {!hasRecorded ? (
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              className={cn(
                'w-full py-4 rounded-xl font-semibold text-base text-primary-foreground flex items-center justify-center gap-2 transition-all',
                isRecording
                  ? 'bg-destructive hover:opacity-90'
                  : darkMode
                    ? 'bg-primary shadow-[0_0_24px_hsl(var(--primary)/0.5)] hover:shadow-[0_0_28px_hsl(var(--primary)/0.55)]'
                    : 'bg-primary hover:opacity-90'
              )}
            >
              <Mic className="w-5 h-5" />
              {isRecording ? 'Stop recording' : 'Start speaking'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onMarkComplete}
              className="w-full py-4 rounded-xl font-semibold text-base bg-success text-success-foreground hover:opacity-90 flex items-center justify-center gap-2"
            >
              Continue
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>

        {/* Coaching hints — red checkmarks, white text; dynamic seconds when recording */}
        {coachingHints?.length ? (
          <div className={cn('rounded-xl p-4', darkMode ? 'bg-[hsl(220_30%_12%_/_0.4)]' : 'bg-muted/20')}>
            <p className="font-bold text-foreground mb-3">Coaching hints</p>
            <ul className="space-y-2 text-foreground text-sm">
              {coachingHints.map((hint, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{hint}</span>
                </li>
              ))}
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  {isRecording ? `You have ${secondsLeft} seconds.` : `You have ${timeLimit} seconds.`}
                </span>
              </li>
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {isRecording ? `You have ${secondsLeft} seconds.` : `You have ${timeLimit} seconds.`}
          </p>
        )}
      </div>
    </div>
  );
}
