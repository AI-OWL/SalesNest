'use client'

/**
 * CallLoadingModal Component
 * 
 * Modal showing "Listening..." state with waveform animation and audio recording
 * Matches wireframe Image 3
 */

import { useEffect, useCallback } from 'react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Mic, X } from 'lucide-react'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'
import { useAudioRecorder } from '@/lib/audio/useAudioRecorder'
import { useAudioPlayback } from '@/lib/audio/useAudioPlayback'
import { cn } from '@/lib/utils'

interface CallLoadingModalProps {
  isOpen: boolean
  leadName: string
  leadRole: string
  leadCompany: string
  onClose: () => void
}

export function CallLoadingModal({
  isOpen,
  leadName,
  leadRole,
  leadCompany,
  onClose,
}: CallLoadingModalProps) {
  const {
    isConnected,
    isAISpeaking,
    sendAudio,
  } = useVoiceSessionStore()

  const initials = leadName
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  // Audio recording callback
  const handleAudioData = useCallback((base64Audio: string) => {
    if (isConnected) {
      sendAudio(base64Audio)
    }
  }, [isConnected, sendAudio])

  // Audio hooks
  const { isRecording, startRecording, stopRecording } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 250,
    onAudioData: handleAudioData,
  })

  const { queueAudio } = useAudioPlayback({
    sampleRate: 24000,
  })

  // Listen for AI audio events
  useEffect(() => {
    const handleAIAudio = (event: CustomEvent) => {
      queueAudio(event.detail.data)
    }

    window.addEventListener('ai-audio', handleAIAudio as EventListener)
    return () => {
      window.removeEventListener('ai-audio', handleAIAudio as EventListener)
    }
  }, [queueAudio])

  // Start recording when connected
  useEffect(() => {
    if (isConnected && !isRecording && isOpen) {
      console.log('Starting audio recording...')
      startRecording()
    }
  }, [isConnected, isRecording, isOpen, startRecording])

  // Stop recording when modal closes
  useEffect(() => {
    if (!isOpen && isRecording) {
      console.log('Stopping audio recording...')
      stopRecording()
    }
  }, [isOpen, isRecording, stopRecording])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (isRecording) {
        stopRecording()
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = () => {
    if (isRecording) {
      stopRecording()
    }
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 p-1 hover:bg-neutral-100 rounded transition-colors"
        >
          <X className="w-5 h-5 text-neutral-600" />
        </button>

        {/* Lead Info */}
        <div className="flex items-center gap-3 mb-8">
          <Avatar className="w-12 h-12 bg-neutral-600">
            <AvatarFallback className="bg-neutral-600 text-white font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div>
            <h3 className="font-semibold text-neutral-900">{leadName}</h3>
            <p className="text-sm text-neutral-600">
              {leadRole} at {leadCompany}
            </p>
          </div>
        </div>

        {/* Listening Text */}
        <div className="text-center mb-6">
          <h2 className="text-xl font-semibold text-neutral-900">
            {isAISpeaking ? 'AI Speaking...' : 'Listening...'}
          </h2>
          {isRecording && (
            <p className="text-sm text-neutral-500 mt-1">Recording audio...</p>
          )}
        </div>

        {/* Waveform Animation */}
        <div className="flex items-center justify-center gap-1 h-24 mb-6">
          {Array.from({ length: 50 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "w-1 rounded-full animate-wave",
                isAISpeaking ? "bg-green-500" : "bg-[#a07b83]"
              )}
              style={{
                animationDelay: `${i * 0.05}s`,
                animationDuration: '1.2s',
              }}
            />
          ))}
        </div>

        {/* Microphone Button */}
        <div className="flex flex-col items-center mb-4">
          <button 
            onClick={handleClose}
            className="w-20 h-20 rounded-full bg-[#a07b83] hover:bg-[#a07b83] transition-colors flex items-center justify-center cursor-pointer"
          >
            <Mic className="w-10 h-10 text-white" />
          </button>
          <p className="text-xs text-neutral-500 mt-2">Click to end recording</p>
        </div>

        {/* Playbook Toggle */}
        <div className="flex items-center justify-center gap-2 text-sm text-neutral-600">
          <span>PLAYBOOK</span>
          <div className="relative inline-block w-10 h-6">
            <input type="checkbox" className="sr-only peer" />
            <div className="w-10 h-6 bg-neutral-300 rounded-full peer peer-checked:bg-[#a07b83] transition-colors" />
            <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-4" />
          </div>
        </div>

        {/* Add waveform animation styles */}
        <style jsx>{`
          @keyframes wave {
            0%, 100% {
              height: 12px;
            }
            50% {
              height: 48px;
            }
          }
          .animate-wave {
            animation: wave 1.2s ease-in-out infinite;
          }
        `}</style>
      </div>
    </div>
  )
}