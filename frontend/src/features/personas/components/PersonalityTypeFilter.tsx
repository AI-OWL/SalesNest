/**
 * Personality Type Filter Component
 * 
 * Filter personas by 16 personality type
 */

import { Persona } from '@/types'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { X } from 'lucide-react'

interface PersonalityTypeFilterProps {
  personas: Persona[]
  selectedType?: string
  onTypeChange: (type: string | undefined) => void
}

// All 16 personality types
const ALL_PERSONALITY_TYPES = [
  { value: 'INTJ-A', label: 'INTJ A (Architect - Assertive)' },
  { value: 'INTJ-T', label: 'INTJ T (Architect - Turbulent)' },
  { value: 'INTP-A', label: 'INTP A (Logician - Assertive)' },
  { value: 'INTP-T', label: 'INTP T (Logician - Turbulent)' },
  { value: 'ENTJ-A', label: 'ENTJ A (Commander - Assertive)' },
  { value: 'ENTJ-T', label: 'ENTJ T (Commander - Turbulent)' },
  { value: 'ENTP-A', label: 'ENTP A (Debater - Assertive)' },
  { value: 'ENTP-T', label: 'ENTP T (Debater - Turbulent)' },
  { value: 'INFJ-A', label: 'INFJ A (Advocate - Assertive)' },
  { value: 'INFJ-T', label: 'INFJ T (Advocate - Turbulent)' },
  { value: 'INFP-A', label: 'INFP A (Mediator - Assertive)' },
  { value: 'INFP-T', label: 'INFP T (Mediator - Turbulent)' },
  { value: 'ENFJ-A', label: 'ENFJ A (Protagonist - Assertive)' },
  { value: 'ENFJ-T', label: 'ENFJ T (Protagonist - Turbulent)' },
  { value: 'ENFP-A', label: 'ENFP A (Campaigner - Assertive)' },
  { value: 'ENFP-T', label: 'ENFP T (Campaigner - Turbulent)' },
  { value: 'ISTJ-A', label: 'ISTJ A (Logistician - Assertive)' },
  { value: 'ISTJ-T', label: 'ISTJ T (Logistician - Turbulent)' },
  { value: 'ISFJ-A', label: 'ISFJ A (Defender - Assertive)' },
  { value: 'ISFJ-T', label: 'ISFJ T (Defender - Turbulent)' },
  { value: 'ESTJ-A', label: 'ESTJ A (Executive - Assertive)' },
  { value: 'ESTJ-T', label: 'ESTJ T (Executive - Turbulent)' },
  { value: 'ESFJ-A', label: 'ESFJ A (Consul - Assertive)' },
  { value: 'ESFJ-T', label: 'ESFJ T (Consul - Turbulent)' },
  { value: 'ISTP-A', label: 'ISTP A (Virtuoso - Assertive)' },
  { value: 'ISTP-T', label: 'ISTP T (Virtuoso - Turbulent)' },
  { value: 'ISFP-A', label: 'ISFP A (Adventurer - Assertive)' },
  { value: 'ISFP-T', label: 'ISFP T (Adventurer - Turbulent)' },
  { value: 'ESTP-A', label: 'ESTP A (Entrepreneur - Assertive)' },
  { value: 'ESTP-T', label: 'ESTP T (Entrepreneur - Turbulent)' },
  { value: 'ESFP-A', label: 'ESFP A (Entertainer - Assertive)' },
  { value: 'ESFP-T', label: 'ESFP T (Entertainer - Turbulent)' },
]

export function PersonalityTypeFilter({ personas, selectedType, onTypeChange }: PersonalityTypeFilterProps) {
  // Get unique personality types from personas (for base type filtering)
  const baseTypes = new Set(
    personas
      .filter(p => p.personality_type_16)
      .map(p => p.personality_type_16!.split('-')[0])
  )

  // Count personas by base type
  const typeCounts = personas.reduce((acc, persona) => {
    if (!persona.personality_type_16) return acc
    const baseType = persona.personality_type_16.split('-')[0]
    acc[baseType] = (acc[baseType] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  // Filter available types to only show those present in personas
  const availableTypes = ALL_PERSONALITY_TYPES.filter(
    type => baseTypes.has(type.value.split('-')[0])
  )

  const handleClear = () => {
    onTypeChange(undefined)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Select value={selectedType || ''} onValueChange={(value) => onTypeChange(value || undefined)}>
        <SelectTrigger className="w-[280px]">
          <SelectValue placeholder="Filter by personality type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">All Types</SelectItem>
          {/* Group by base type */}
          {Array.from(baseTypes).sort().map((baseType) => {
            const assertiveCount = personas.filter(p => p.personality_type_16 === `${baseType}-A`).length
            const turbulentCount = personas.filter(p => p.personality_type_16 === `${baseType}-T`).length
            
            return (
              <div key={baseType}>
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground bg-muted">
                  {baseType} ({typeCounts[baseType] || 0})
                </div>
                {assertiveCount > 0 && (
                  <SelectItem value={`${baseType}-A`}>
                    {baseType}-A (Assertive) - {assertiveCount}
                  </SelectItem>
                )}
                {turbulentCount > 0 && (
                  <SelectItem value={`${baseType}-T`}>
                    {baseType}-T (Turbulent) - {turbulentCount}
                  </SelectItem>
                )}
              </div>
            )
          })}
        </SelectContent>
      </Select>

      {selectedType && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleClear}
          className="gap-2"
        >
          <X className="w-4 h-4" />
          Clear filter
        </Button>
      )}

      {selectedType && (
        <Badge variant="secondary" className="text-sm">
          {personas.filter(p => p.personality_type_16 === selectedType).length} persona{personas.filter(p => p.personality_type_16 === selectedType).length !== 1 ? 's' : ''}
        </Badge>
      )}
    </div>
  )
}

