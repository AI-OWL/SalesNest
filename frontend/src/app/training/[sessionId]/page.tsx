'use client';

/**
 * Training Session Page
 *
 * Minimal immersive UI for voice conversation with AI persona
 * - Persona avatar center stage
 * - AI thinking indicator
 * - No distractions during call
 * - Gamified design (Duolingo-style)
 */

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAudioRecorder, useAudioPlayback } from '@/lib/audio';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useAuthStore } from '@/store/authStore';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Mic, MicOff, Phone } from 'lucide-react';

export default function TrainingSessionPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;

  // Zustand store
  const {
    isConnected,
    isConnecting,
    connectionError,
    isAIThinking,
    isAISpeaking,
    personaName,
    sessionSummary,
    connect,
    disconnect,
    sendAudio,
    endSession,
    setPersonaName,
  } = useVoiceSessionStore();

  // Debug: Log session summary changes
  useEffect(() => {
    console.log('[Session] sessionSummary changed:', sessionSummary);
  }, [sessionSummary]);

  // Local state
  const [isMuted, setIsMuted] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  // Get token from auth store
  const { getToken } = useAuthStore();

  // Get token from Supabase auth
  useEffect(() => {
    const loadToken = async () => {
      const authToken = await getToken();
      setToken(authToken);
    };
    loadToken();
  }, [getToken]);

  // Audio recording
  const {
    isRecording,
    startRecording,
    stopRecording,
    error: recordError,
  } = useAudioRecorder({
    onAudioData: (base64Audio) => {
      console.log('[AudioRecorder] Received audio data, length:', base64Audio.length);
      console.log('[AudioRecorder] isMuted:', isMuted, 'isConnected:', isConnected);
      if (!isMuted && isConnected) {
        console.log('[AudioRecorder] Sending audio to WebSocket');
        sendAudio(base64Audio);
      } else {
        console.log('[AudioRecorder] Skipping audio send - muted or not connected');
      }
    },
    onError: (error) => {
      console.error('Recording error:', error);
    },
  });

  // Audio playback
  const {
    queueAudio,
    clearQueue,
    error: playbackError,
  } = useAudioPlayback({
    onPlaybackStart: () => {
      console.log('AI started speaking');
    },
    onPlaybackEnd: () => {
      console.log('AI finished speaking');
    },
  });

  // Connect to WebSocket when component mounts
  useEffect(() => {
    if (token && sessionId && !isConnected && !isConnecting) {
      console.log('Initiating WebSocket connection...');
      connect(sessionId, token);
    }

    // Cleanup only on unmount, not on every render
    return () => {
      console.log('Component unmounting, disconnecting WebSocket');
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sessionId]); // Only depend on token and sessionId, not connect/disconnect

  // Start recording when connected
  useEffect(() => {
    if (isConnected && !isRecording) {
      console.log('Starting audio recording...');
      startRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]); // Only trigger when connection status changes

  // Handle incoming audio from AI
  useEffect(() => {
    const handleAIAudio = (event: CustomEvent) => {
      const { data } = event.detail;
      console.log('[Training] Received AI audio, queuing for playback');
      queueAudio(data); // data is base64
    };

    window.addEventListener('ai-audio', handleAIAudio as EventListener);

    return () => {
      window.removeEventListener('ai-audio', handleAIAudio as EventListener);
    };
  }, [queueAudio]);

  // Handle session end
  useEffect(() => {
    // Only navigate if we have a REAL session summary with actual data
    if (sessionSummary && typeof sessionSummary === 'object' && Object.keys(sessionSummary).length > 0) {
      console.log('[Session] Ending session, navigating to results with summary:', sessionSummary);
      // Navigate to score celebration page
      router.push(`/training/${sessionId}/results`);
    } else if (sessionSummary) {
      console.warn('[Session] Invalid session summary, not navigating:', sessionSummary);
    }
  }, [sessionSummary, sessionId, router]);

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  // End session
  const handleEndSession = useCallback(() => {
    stopRecording();
    clearQueue();
    endSession();
  }, [stopRecording, clearQueue, endSession]);

  // Get persona initial from name
  const getInitials = (name: string | null) => {
    if (!name) return 'AI';
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  // Show loading state
  if (isConnecting) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
          <p className="text-lg text-gray-700">Connecting to your sales coach...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (connectionError) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-orange-50 flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="text-6xl mb-4">😢</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Connection Failed</h1>
          <p className="text-gray-600 mb-6">{connectionError}</p>
          <Button onClick={() => router.push('/')}>
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  // Main training UI
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50 flex flex-col">
      {/* Header with session info */}
      <div className="p-6 flex justify-between items-center">
        <Badge variant="secondary" className="text-sm">
          {isRecording ? (
            <span className="flex items-center gap-2">
              <span className="animate-pulse w-2 h-2 bg-red-500 rounded-full"></span>
              Recording
            </span>
          ) : (
            'Ready'
          )}
        </Badge>

        <Button
          variant="destructive"
          size="sm"
          onClick={handleEndSession}
          className="gap-2"
        >
          <Phone className="w-4 h-4" />
          End Session
        </Button>
      </div>

      {/* Main content - Persona Avatar */}
      <div className="flex-1 flex flex-col items-center justify-center gap-8 px-4">
        {/* Avatar */}
        <div className="relative">
          {/* Pulsing ring when AI is speaking */}
          {isAISpeaking && (
            <div className="absolute inset-0 animate-ping">
              <div className="w-full h-full rounded-full bg-purple-400 opacity-75"></div>
            </div>
          )}

          {/* Thinking ring */}
          {isAIThinking && !isAISpeaking && (
            <div className="absolute inset-0">
              <div className="w-full h-full rounded-full border-4 border-purple-400 animate-spin border-t-transparent"></div>
            </div>
          )}

          {/* Avatar */}
          <Avatar className="w-48 h-48 border-4 border-white shadow-2xl">
            <AvatarFallback className="text-4xl font-bold bg-gradient-to-br from-purple-500 to-pink-500 text-white">
              {getInitials(personaName)}
            </AvatarFallback>
          </Avatar>
        </div>

        {/* Persona name */}
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            {personaName || 'AI Sales Persona'}
          </h1>

          {/* Status indicator */}
          <div className="flex items-center justify-center gap-2 text-gray-600">
            {isAIThinking && !isAISpeaking && (
              <div className="flex items-center gap-1">
                <span className="animate-bounce">.</span>
                <span className="animate-bounce animation-delay-200">.</span>
                <span className="animate-bounce animation-delay-400">.</span>
                <span className="ml-2">Thinking</span>
              </div>
            )}
            {isAISpeaking && (
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <div className="w-1 h-4 bg-purple-500 animate-sound-wave"></div>
                  <div className="w-1 h-4 bg-purple-500 animate-sound-wave animation-delay-100"></div>
                  <div className="w-1 h-4 bg-purple-500 animate-sound-wave animation-delay-200"></div>
                </div>
                <span>Speaking...</span>
              </div>
            )}
            {!isAIThinking && !isAISpeaking && (
              <span>Listening...</span>
            )}
          </div>
        </div>

        {/* Tip */}
        <div className="max-w-md text-center text-sm text-gray-600 bg-white/50 rounded-lg p-4">
          💡 <strong>Tip:</strong> Speak naturally like you're on a real sales call. The AI will respond and challenge you just like a real prospect!
        </div>
      </div>

      {/* Footer controls */}
      <div className="p-6 flex justify-center">
        <Button
          variant={isMuted ? "outline" : "default"}
          size="lg"
          onClick={toggleMute}
          className="rounded-full w-16 h-16 shadow-lg"
        >
          {isMuted ? (
            <MicOff className="w-6 h-6" />
          ) : (
            <Mic className="w-6 h-6" />
          )}
        </Button>
      </div>

      {/* Custom animations */}
      <style jsx global>{`
        @keyframes sound-wave {
          0%, 100% { height: 1rem; }
          50% { height: 2rem; }
        }

        .animate-sound-wave {
          animation: sound-wave 0.6s ease-in-out infinite;
        }

        .animation-delay-100 {
          animation-delay: 100ms;
        }

        .animation-delay-200 {
          animation-delay: 200ms;
        }

        .animation-delay-400 {
          animation-delay: 400ms;
        }
      `}</style>
    </div>
  );
}
