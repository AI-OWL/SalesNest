'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, User, MessageSquare, Play, Pause, RotateCcw, Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RoleplayBlock } from '../../types';

interface RoleplayCardProps {
  block: RoleplayBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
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

  const { scenario, persona, prospectRole: contentProspectRole, prospectFirstLine, coachingHints, timeLimit: contentTimeLimit } = block.content;
  const yourRole = 'Sales rep';
  const prospectRole = contentProspectRole ?? persona ?? 'Prospect';
  const prospectPrompt = prospectFirstLine ?? scenario;
  const timeLimit = contentTimeLimit ?? 30;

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
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setAudioBlob(blob);
        setHasRecorded(true);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => {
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

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            'inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-6',
            darkMode ? 'bg-muted text-muted-foreground' : 'bg-muted text-muted-foreground'
          )}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="text-xs font-bold uppercase tracking-wider">
            Roleplay Card
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground mb-6"
        >
          {block.title}
        </motion.h1>
      </div>

      {/* Participants & Scenario Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className={cn(
          'rounded-2xl border-2 overflow-hidden shadow-sm',
          darkMode ? 'bg-background border-border' : 'bg-white border-border'
        )}
      >
        {/* Participants */}
        <div className="px-6 py-6 border-b-2 border-border">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col items-center flex-1">
              <div className={cn(
                'w-20 h-20 rounded-2xl flex items-center justify-center mb-3 shadow-md',
                darkMode 
                  ? 'bg-gradient-to-br from-primary to-primary/80' 
                  : 'bg-gradient-to-br from-primary to-primary/90'
              )}>
                <Mic className="w-9 h-9 text-primary-foreground" />
              </div>
              <div className="text-center">
                <div className="font-bold text-base text-foreground">You</div>
                <div className="text-sm text-muted-foreground font-medium">{yourRole}</div>
              </div>
            </div>

            <div className="flex-shrink-0 px-4">
              <div className="relative">
                <div className={cn(
                  'w-0.5 h-16 sm:w-16 sm:h-0.5',
                  darkMode ? 'bg-gradient-to-b sm:bg-gradient-to-r from-transparent via-primary to-transparent' : 'bg-gradient-to-b sm:bg-gradient-to-r from-transparent via-primary to-transparent'
                )} />
                <div className={cn(
                  'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full shadow-lg animate-pulse',
                  darkMode ? 'bg-primary' : 'bg-primary'
                )} />
              </div>
            </div>

            <div className="flex flex-col items-center flex-1">
              <div className={cn(
                'w-20 h-20 rounded-2xl flex items-center justify-center mb-3 shadow-md',
                darkMode 
                  ? 'bg-gradient-to-br from-primary to-primary/80' 
                  : 'bg-gradient-to-br from-primary to-primary/90'
              )}>
                <User className="w-9 h-9 text-primary-foreground" />
              </div>
              <div className="text-center">
                <div className="font-bold text-base text-foreground">Prospect</div>
                <div className="text-sm text-muted-foreground font-medium">{prospectRole}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Scenario */}
        <div className="px-6 py-5">
          <div className="mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              {prospectFirstLine ? 'Prospect says:' : 'Scenario:'}
            </span>
          </div>
          <p className="text-base leading-relaxed text-foreground font-medium mb-4">
            {prospectFirstLine ? `"${prospectPrompt}"` : prospectPrompt}
          </p>

          <div className={cn(
            'flex items-center gap-2 pt-4 border-t-2',
            darkMode ? 'border-border/60' : 'border-border'
          )}>
            <Mic className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground font-medium">Your turn — how do you respond?</span>
          </div>
        </div>
      </motion.div>

      {/* Recording Status */}
      <AnimatePresence>
        {isRecording && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-red-50 dark:bg-red-950/30 border-2 border-red-500 rounded-2xl p-6 shadow-lg"
          >
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                  className="w-5 h-5 bg-red-500 rounded-full shadow-lg"
                />
                <span className="font-bold text-lg text-red-900 dark:text-red-100">Recording...</span>
              </div>
              <div className="text-3xl font-extrabold text-red-900 dark:text-red-100 tabular-nums">
                {formatTime(recordingTime)} / {formatTime(timeLimit)}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recorded Audio Controls */}
      <AnimatePresence>
        {hasRecorded && !isRecording && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="bg-success/10 dark:bg-success/20 border-2 border-success rounded-2xl p-6 shadow-lg"
          >
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-success rounded-full flex items-center justify-center shadow-md">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                    <path d="M5 13l4 4L19 7"/>
                  </svg>
                </div>
                <div>
                  <div className="font-bold text-lg text-foreground">Recording complete!</div>
                  <div className="text-sm text-muted-foreground font-medium">Duration: {formatTime(recordingTime)}</div>
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={playRecording}
                  className="px-5 py-3 bg-success text-white rounded-xl font-bold hover:bg-success/90 transition-all flex items-center gap-2 shadow-md"
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  onClick={resetRecording}
                  className={cn(
                    'px-5 py-3 rounded-xl font-bold transition-all flex items-center gap-2 shadow-md',
                    darkMode 
                      ? 'bg-muted text-foreground hover:bg-muted/80' 
                      : 'bg-muted text-foreground hover:bg-muted/80'
                  )}
                >
                  <RotateCcw className="w-5 h-5" />
                  Retry
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Button */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="flex justify-center"
      >
        {!hasRecorded ? (
          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={cn(
              'px-12 py-5 rounded-2xl font-bold text-lg text-white transition-all flex items-center justify-center gap-3 shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]',
              isRecording
                ? 'bg-gradient-to-r from-red-500 to-red-600'
                : 'bg-gradient-to-r from-primary to-primary/90'
            )}
          >
            <Mic className="w-6 h-6" />
            {isRecording ? 'Stop recording' : 'Start speaking'}
          </button>
        ) : (
          <button
            onClick={onMarkComplete}
            className="px-12 py-5 rounded-2xl font-bold text-lg text-white transition-all flex items-center justify-center gap-3 shadow-lg bg-gradient-to-r from-success to-success/90 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]"
          >
            Continue
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
          </button>
        )}
      </motion.div>

      {/* Coaching Hints */}
      {!isRecording && !hasRecorded && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className={cn(
            'rounded-2xl border-2 p-6 shadow-sm',
            darkMode ? 'bg-background border-border' : 'bg-white border-border'
          )}
        >
          <div className="flex items-start gap-4 mb-4">
            <div className={cn(
              'w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-sm',
              darkMode ? 'bg-primary/20' : 'bg-primary/10'
            )}>
              <Lightbulb className={cn('w-6 h-6', darkMode ? 'text-primary' : 'text-primary')} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-lg text-primary mb-1.5">Coaching hints</h3>
              {coachingHints?.length ? (
                <ul className="space-y-2">
                  {coachingHints.map((hint, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-foreground leading-relaxed">
                      <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                      <span className="font-medium">{hint}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground leading-relaxed font-medium">
                  Speak naturally as if you're on a real call.
                </p>
              )}
            </div>
          </div>
          <div className={cn(
            'rounded-xl px-4 py-3 text-center border-2',
            darkMode 
              ? 'bg-primary/10 border-primary/30' 
              : 'bg-primary/5 border-primary/20'
          )}>
            <span className="font-bold text-primary">You have {timeLimit} seconds.</span>
          </div>
        </motion.div>
      )}
    </div>
  );
}