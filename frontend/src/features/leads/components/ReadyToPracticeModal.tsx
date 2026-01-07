'use client'

/**
 * ReadyToPracticeModal Component
 * 
 * Modal showing AI coaching tips with microphone button
 * Matches wireframe Image 2
 */

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Checkbox } from '@/components/ui/checkbox'
import { Mic, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ReadyToPracticeModalProps {
  isOpen: boolean
  leadName: string
  leadRole: string
  leadCompany: string
  onClose: () => void
  onStartRecording: () => void
}

const AI_COACHING_TIPS = [
  'Speak clearly and confidently',
  'Address objections directly',
  'Focus on value proposition',
]

export function ReadyToPracticeModal({
  isOpen,
  leadName,
  leadRole,
  leadCompany,
  onClose,
  onStartRecording,
}: ReadyToPracticeModalProps) {
  if (!isOpen) return null

  const initials = leadName
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 hover:bg-neutral-100 rounded transition-colors"
        >
          <X className="w-5 h-5 text-neutral-600" />
        </button>

        {/* Lead Info */}
        <div className="flex items-center gap-3 mb-6">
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

        {/* Ready to Practice */}
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold text-neutral-900 mb-2">
            Ready to practice?
          </h2>
          <p className="text-sm text-neutral-600">
            You'll have a conversation with {leadName}. Use your microphone to respond to their questions and objections.
          </p>
        </div>

        {/* AI Coaching Tips */}
        <div className="bg-rose-50 rounded-lg p-4 mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Checkbox checked disabled className="border-rose-300" />
            <span className="text-sm font-medium text-neutral-900">
              AI Coaching Tips
            </span>
          </div>
          <ul className="space-y-2">
            {AI_COACHING_TIPS.map((tip, index) => (
              <li key={index} className="flex items-start gap-2 text-sm text-neutral-700">
                <span className="text-rose-500 mt-0.5">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Microphone Button */}
        <div className="flex flex-col items-center mb-4">
          <button
            onClick={onStartRecording}
            className="w-20 h-20 rounded-full bg-rose-100 hover:bg-rose-200 transition-colors flex items-center justify-center group"
          >
            <Mic className="w-10 h-10 text-rose-600" />
          </button>
          <p className="text-xs text-neutral-500 mt-2">Click to start recording</p>
        </div>

        {/* Playbook Toggle */}
        <div className="flex items-center justify-center gap-2 text-sm text-neutral-600">
          <span>PLAYBOOK</span>
          <div className="relative inline-block w-10 h-6">
            <input type="checkbox" className="sr-only peer" />
            <div className="w-10 h-6 bg-neutral-300 rounded-full peer peer-checked:bg-rose-500 transition-colors" />
            <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-4" />
          </div>
        </div>
      </div>
    </div>
  )
}