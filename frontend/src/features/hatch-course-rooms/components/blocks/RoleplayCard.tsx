'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, User, MessageSquare, Play, Pause, RotateCcw } from 'lucide-react';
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
    <div className="p-4 sm:p-6 bg-transparent">
      <div className="w-full max-w-2xl mx-auto">
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
          'inline-flex items-center gap-2 px-3 py-1.5 rounded-full border mb-4 text-xs',
          darkMode ? 'bg-primary/20 border-primary/30 text-primary-foreground' : 'bg-purple-100 border-purple-200'
        )}
        >
          <MessageSquare className="w-4 h-4 text-purple-600" />
          <span className="text-sm font-bold text-purple-600 uppercase tracking-wide">
            Roleplay Card
          </span>
        </motion.div>

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={cn('text-2xl sm:text-3xl font-bold mb-5', darkMode ? 'text-foreground' : 'text-gray-900')}
        >
          {block.title}
        </motion.h1>

        {/* Participants */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex items-center justify-between mb-5"
        >
          {/* You */}
          <div className="flex flex-col items-center">
            <div className={cn(
              'w-14 h-14 rounded-full border-2 flex items-center justify-center mb-2',
              darkMode ? 'bg-primary/25 border-primary/40' : 'bg-purple-100 border-purple-200'
            )}>
              <Mic className={cn('w-5 h-5', darkMode ? 'text-primary-foreground' : 'text-purple-600')} />
            </div>
            <div className="text-center">
              <div className={cn('font-bold', darkMode ? 'text-foreground' : 'text-gray-900')}>You</div>
              <div className={cn('text-sm', darkMode ? 'text-muted-foreground' : 'text-gray-500')}>{yourRole}</div>
            </div>
          </div>

          {/* Divider */}
          <div className={cn('flex-1 mx-4 sm:mx-6 border-t-2 border-dashed', darkMode ? 'border-primary/30' : 'border-gray-300')} />

          {/* Prospect */}
          <div className="flex flex-col items-center">
            <div className={cn(
              'w-14 h-14 rounded-full border-2 flex items-center justify-center mb-2',
              darkMode ? 'bg-primary/25 border-primary/40' : 'bg-purple-100 border-purple-200'
            )}>
              <User className={cn('w-5 h-5', darkMode ? 'text-primary-foreground' : 'text-purple-600')} />
            </div>
            <div className="text-center">
              <div className={cn('font-bold', darkMode ? 'text-foreground' : 'text-gray-900')}>Prospect</div>
              <div className={cn('text-sm', darkMode ? 'text-muted-foreground' : 'text-gray-500')}>{prospectRole}</div>
            </div>
          </div>
        </motion.div>

        {/* Scenario / Prospect message */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="p-5 mb-4 bg-transparent border-0 shadow-none"
        >
          <div className="flex items-start gap-2 mb-2">
            <span className={cn('text-xs font-semibold', darkMode ? 'text-primary' : 'text-purple-600')}>
              {prospectFirstLine ? 'Prospect:' : 'Scenario:'}
            </span>
          </div>
          <p className={cn('text-base leading-relaxed mb-4', darkMode ? 'text-card-foreground' : 'text-gray-900')}>
            {prospectFirstLine ? `"${prospectPrompt}"` : prospectPrompt}
          </p>

          {/* Recording prompt */}
          <div className={cn('flex items-center gap-2 pt-3 border-t', darkMode ? 'text-muted-foreground border-primary/20' : 'text-gray-600 border-gray-100')}>
            <Mic className="w-3.5 h-3.5" />
            <span className="text-xs">Your turn — how do you respond?</span>
          </div>
        </motion.div>

        {/* Recording Status */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-red-50 border-2 border-red-200 rounded-xl p-4 mb-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 1, repeat: Infinity }}
                    className="w-4 h-4 bg-red-500 rounded-full"
                  />
                  <span className="font-semibold text-red-900">Recording...</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-2xl font-bold text-red-900">
                    {formatTime(recordingTime)} / {formatTime(timeLimit)}
                  </span>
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
              className="bg-green-50 border-2 border-green-200 rounded-xl p-4 mb-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                      <path d="M5 13l4 4L19 7"/>
                    </svg>
                  </div>
                  <div>
                    <div className="font-semibold text-green-900">Recording complete!</div>
                    <div className="text-sm text-green-700">Duration: {formatTime(recordingTime)}</div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={playRecording}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-all flex items-center gap-2"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isPlaying ? 'Pause' : 'Play'}
                  </button>
                  <button
                    onClick={resetRecording}
                    className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg font-semibold hover:bg-gray-300 transition-all flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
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
          className="flex flex-col gap-4"
        >
          {!hasRecorded ? (
            <button
              onClick={isRecording ? stopRecording : startRecording}
              className={`w-full py-4 rounded-xl font-semibold text-base text-white transition-all flex items-center justify-center gap-2 shadow-md ${
                isRecording
                  ? 'bg-red-500 hover:bg-red-600'
                  : 'bg-gradient-to-r from-purple-600 to-purple-500 hover:shadow-purple-500/50 hover:scale-[1.02]'
              }`}
            >
              <Mic className="w-5 h-5" />
              {isRecording ? 'Stop recording' : 'Start speaking'}
            </button>
          ) : (
            <button
              onClick={onMarkComplete}
              className="w-full py-4 rounded-xl font-semibold text-base text-white transition-all flex items-center justify-center gap-2 shadow-md bg-gradient-to-r from-green-600 to-green-500 hover:shadow-green-500/50 hover:scale-[1.02]"
            >
              Continue
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </button>
          )}
        </motion.div>

        {/* Tips */}
        {!isRecording && !hasRecorded && (coachingHints?.length ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-4 p-3 bg-transparent border-0 shadow-none"
          >
            <div className={cn('font-semibold mb-1.5 text-sm', darkMode ? 'text-primary' : 'text-purple-900')}>Coaching hints</div>
            <ul className={cn('text-xs space-y-0.5 list-disc list-inside', darkMode ? 'text-card-foreground' : 'text-purple-700')}>
              {coachingHints.map((hint, i) => (
                <li key={i}>{hint}</li>
              ))}
            </ul>
            <p className={cn('text-xs mt-1.5', darkMode ? 'text-muted-foreground' : 'text-purple-600')}>You have {timeLimit} seconds.</p>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-4 p-3 bg-transparent border-0 shadow-none"
          >
            <div className="flex items-start gap-2">
              <div className={cn(
                'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-sm',
                darkMode ? 'bg-primary/20' : 'bg-purple-100'
              )}>
                <span>💡</span>
              </div>
              <div>
                <div className={cn('font-semibold mb-0.5 text-sm', darkMode ? 'text-primary' : 'text-purple-900')}>Pro tip</div>
                <div className={cn('text-xs leading-relaxed', darkMode ? 'text-muted-foreground' : 'text-purple-700')}>
                  Speak naturally as if you're on a real call. You have {timeLimit} seconds.
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}