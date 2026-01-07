'use client'

/**
 * SelectCallOptionsModal Component
 * 
 * Modal for selecting difficulty level and persona gender
 * Matches wireframe Image 1
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SelectCallOptionsModalProps {
  isOpen: boolean
  onClose: () => void
  onStartCall: (difficulty: string, gender: string) => void
}

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Professional']
const GENDERS = ['Male', 'Female']

export function SelectCallOptionsModal({
  isOpen,
  onClose,
  onStartCall,
}: SelectCallOptionsModalProps) {
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('')
  const [selectedGender, setSelectedGender] = useState<string>('')

  const handleSubmit = () => {
    if (selectedDifficulty && selectedGender) {
      onStartCall(selectedDifficulty, selectedGender)
    }
  }

  if (!isOpen) return null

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

        {/* Select Difficulty */}
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-3">
            Select Difficulty
          </h3>
          <div className="grid grid-cols-3 gap-3">
            {DIFFICULTIES.map((difficulty) => (
              <button
                key={difficulty}
                onClick={() => setSelectedDifficulty(difficulty)}
                className={cn(
                  'px-4 py-3 rounded-lg border-2 font-medium transition-all',
                  selectedDifficulty === difficulty
                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                )}
              >
                {difficulty}
              </button>
            ))}
          </div>
        </div>

        {/* Select Persona */}
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-3">
            Select Persona
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {GENDERS.map((gender) => (
              <button
                key={gender}
                onClick={() => setSelectedGender(gender)}
                className={cn(
                  'px-4 py-3 rounded-lg border-2 font-medium transition-all',
                  selectedGender === gender
                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                )}
              >
                {gender}
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 border-neutral-300"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!selectedDifficulty || !selectedGender}
            className="flex-1 bg-rose-500 hover:bg-rose-600 text-white disabled:opacity-50"
          >
            Start Call
          </Button>
        </div>
      </div>
    </div>
  )
}