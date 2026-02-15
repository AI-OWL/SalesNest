'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, User, MessageSquare, Play, Pause, RotateCcw } from 'lucide-react';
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
    <div className={`min-h-screen flex items-center justify-center p-4 sm:p-8 ${
      darkMode ? 'bg-gray-900' : 'bg-gradient-to-br from-purple-50 via-white to-pink-50'
    }`}>
      <div className="w-full max-w-3xl">
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-100 border border-purple-200 mb-6"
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
          className={`text-4xl font-bold mb-8 ${darkMode ? 'text-white' : 'text-gray-900'}`}
        >
          {block.title}
        </motion.h1>

        {/* Participants */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex items-center justify-between mb-8"
        >
          {/* You */}
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-purple-100 border-4 border-purple-200 flex items-center justify-center mb-3">
              <Mic className="w-8 h-8 text-purple-600" />
            </div>
            <div className="text-center">
              <div className={`font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>You</div>
              <div className="text-sm text-gray-500">{yourRole}</div>
            </div>
          </div>

          {/* Divider */}
          <div className="flex-1 mx-8 border-t-2 border-dashed border-gray-300" />

          {/* Prospect */}
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-purple-100 border-4 border-purple-200 flex items-center justify-center mb-3">
              <User className="w-8 h-8 text-purple-600" />
            </div>
            <div className="text-center">
              <div className={`font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Prospect</div>
              <div className="text-sm text-gray-500">{prospectRole}</div>
            </div>
          </div>
        </motion.div>

        {/* Scenario / Prospect message */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white rounded-2xl p-8 shadow-lg mb-6 border border-gray-100"
        >
          <div className="flex items-start gap-3 mb-4">
            <span className="text-sm font-semibold text-purple-600">
              {prospectFirstLine ? 'Prospect:' : 'Scenario:'}
            </span>
          </div>
          <p className="text-lg leading-relaxed mb-6 text-gray-900">
            {prospectFirstLine ? `"${prospectPrompt}"` : prospectPrompt}
          </p>

          {/* Recording prompt */}
          <div className="flex items-center gap-2 text-gray-600 pt-4 border-t border-gray-100">
            <Mic className="w-4 h-4" />
            <span className="text-sm">Your turn — how do you respond?</span>
          </div>
        </motion.div>

        {/* Recording Status */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-red-50 border-2 border-red-200 rounded-2xl p-6 mb-6"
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
              className="bg-green-50 border-2 border-green-200 rounded-2xl p-6 mb-6"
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
              className={`w-full py-6 rounded-2xl font-bold text-lg text-white transition-all flex items-center justify-center gap-3 shadow-lg ${
                isRecording
                  ? 'bg-red-500 hover:bg-red-600'
                  : 'bg-gradient-to-r from-purple-600 to-purple-500 hover:shadow-purple-500/50 hover:scale-[1.02]'
              }`}
            >
              <Mic className="w-6 h-6" />
              {isRecording ? 'Stop recording' : 'Start speaking'}
            </button>
          ) : (
            <button
              onClick={onMarkComplete}
              className="w-full py-6 rounded-2xl font-bold text-lg text-white transition-all flex items-center justify-center gap-3 shadow-lg bg-gradient-to-r from-green-600 to-green-500 hover:shadow-green-500/50 hover:scale-[1.02]"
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
            className="mt-6 p-4 bg-purple-50 border border-purple-100 rounded-xl"
          >
            <div className="font-semibold text-purple-900 mb-2">Coaching hints</div>
            <ul className="text-sm text-purple-700 space-y-1 list-disc list-inside">
              {coachingHints.map((hint, i) => (
                <li key={i}>{hint}</li>
              ))}
            </ul>
            <p className="text-sm text-purple-600 mt-2">You have {timeLimit} seconds.</p>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-6 p-4 bg-purple-50 border border-purple-100 rounded-xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center shrink-0">
                <span className="text-lg">💡</span>
              </div>
              <div>
                <div className="font-semibold text-purple-900 mb-1">Pro tip</div>
                <div className="text-sm text-purple-700 leading-relaxed">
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