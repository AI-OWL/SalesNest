'use client'

/**
 * SelectCallOptionsModal Component
 * 
 * Modal for selecting difficulty level and persona personality type
 * Uses 16 personality types system with clusters
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { X, Brain, Zap, Heart, Target } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SelectCallOptionsModalProps {
  isOpen: boolean
  onClose: () => void
  onStartCall: (difficulty: string, personalityType: string) => void
}

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Professional']

// Persona clusters with their personality types
const PERSONA_CLUSTERS = [
  {
    name: 'Strategist',
    icon: Brain,
    color: 'from-blue-500 to-indigo-600',
    borderColor: 'border-blue-500',
    bgColor: 'bg-blue-50',
    textColor: 'text-blue-700',
    description: 'Logic-driven, results-focused',
    types: [
      { code: 'INTJ-A', label: 'Architect' },
      { code: 'INTJ-T', label: 'Architect' },
      { code: 'ENTJ-A', label: 'Commander' },
      { code: 'ENTJ-T', label: 'Commander' },
    ]
  },
  {
    name: 'Explorer',
    icon: Zap,
    color: 'from-purple-500 to-pink-600',
    borderColor: 'border-purple-500',
    bgColor: 'bg-purple-50',
    textColor: 'text-purple-700',
    description: 'Creative, vision-focused',
    types: [
      { code: 'ENFP-A', label: 'Campaigner' },
      { code: 'ENFP-T', label: 'Campaigner' },
      { code: 'INFP-A', label: 'Mediator' },
      { code: 'INFP-T', label: 'Mediator' },
      { code: 'ENTP-A', label: 'Debater' },
      { code: 'ENTP-T', label: 'Debater' },
      { code: 'INTP-A', label: 'Logician' },
      { code: 'INTP-T', label: 'Logician' },
    ]
  },
  {
    name: 'Supporter',
    icon: Heart,
    color: 'from-green-500 to-emerald-600',
    borderColor: 'border-green-500',
    bgColor: 'bg-green-50',
    textColor: 'text-green-700',
    description: 'Trust-building, empathetic',
    types: [
      { code: 'ISFJ-A', label: 'Defender' },
      { code: 'ISFJ-T', label: 'Defender' },
      { code: 'ESFJ-A', label: 'Consul' },
      { code: 'ESFJ-T', label: 'Consul' },
      { code: 'ENFJ-A', label: 'Protagonist' },
      { code: 'ENFJ-T', label: 'Protagonist' },
      { code: 'INFJ-A', label: 'Advocate' },
      { code: 'INFJ-T', label: 'Advocate' },
    ]
  },
  {
    name: 'Doer',
    icon: Target,
    color: 'from-orange-500 to-red-600',
    borderColor: 'border-orange-500',
    bgColor: 'bg-orange-50',
    textColor: 'text-orange-700',
    description: 'Action-oriented, practical',
    types: [
      { code: 'ESTP-A', label: 'Entrepreneur' },
      { code: 'ESTP-T', label: 'Entrepreneur' },
      { code: 'ISTP-A', label: 'Virtuoso' },
      { code: 'ISTP-T', label: 'Virtuoso' },
      { code: 'ESFP-A', label: 'Entertainer' },
      { code: 'ESFP-T', label: 'Entertainer' },
      { code: 'ISFP-A', label: 'Adventurer' },
      { code: 'ISFP-T', label: 'Adventurer' },
    ]
  }
]

export function SelectCallOptionsModal({
  isOpen,
  onClose,
  onStartCall,
}: SelectCallOptionsModalProps) {
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('')
  const [selectedCluster, setSelectedCluster] = useState<string>('')
  const [selectedPersonality, setSelectedPersonality] = useState<string>('')

  const handleSubmit = () => {
    if (selectedDifficulty && selectedPersonality) {
      onStartCall(selectedDifficulty, selectedPersonality)
    }
  }

  if (!isOpen) return null

  const currentCluster = PERSONA_CLUSTERS.find(c => c.name === selectedCluster)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl mx-4 p-6 max-h-[90vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 hover:bg-neutral-100 rounded transition-colors z-10"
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
                    ? 'border-crm-accent bg-crm-accent text-white'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                )}
              >
                {difficulty}
              </button>
            ))}
          </div>
        </div>

        {/* Select Persona Cluster */}
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-3">
            Select Persona Type
          </h3>
          <div className="grid grid-cols-2 gap-3 mb-4">
            {PERSONA_CLUSTERS.map((cluster) => {
              const Icon = cluster.icon
              return (
                <button
                  key={cluster.name}
                  onClick={() => {
                    setSelectedCluster(cluster.name)
                    setSelectedPersonality('') // Reset personality when cluster changes
                  }}
                  className={cn(
                    'p-4 rounded-lg border-2 transition-all text-left',
                    selectedCluster === cluster.name
                      ? `${cluster.borderColor} ${cluster.bgColor}`
                      : 'border-neutral-200 bg-white hover:border-neutral-300'
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className={cn(
                      'w-10 h-10 rounded-lg flex items-center justify-center bg-gradient-to-br',
                      cluster.color
                    )}>
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h4 className={cn(
                        'font-semibold',
                        selectedCluster === cluster.name ? cluster.textColor : 'text-neutral-900'
                      )}>
                        {cluster.name}
                      </h4>
                      <p className="text-xs text-neutral-600 mt-0.5">
                        {cluster.description}
                      </p>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Personality Types within Selected Cluster */}
          {currentCluster && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-neutral-700">
                Choose specific personality:
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {currentCluster.types.map((type) => (
                  <button
                    key={type.code}
                    onClick={() => setSelectedPersonality(type.code)}
                    className={cn(
                      'px-3 py-2 rounded-lg border-2 font-medium transition-all text-sm',
                      selectedPersonality === type.code
                        ? `${currentCluster.borderColor} ${currentCluster.bgColor} ${currentCluster.textColor}`
                        : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                    )}
                  >
                    <div className="font-semibold">{type.code}</div>
                    <div className="text-xs opacity-75">{type.label}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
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
            disabled={!selectedDifficulty || !selectedPersonality}
            className="flex-1 bg-crm-accent hover:bg-crm-accent/85 text-white disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Start Call
          </Button>
        </div>
      </div>
    </div>
  )
}