/**
 * Personas API Client - WITH DETAILED ERROR LOGGING
 */
import { Persona, CreatePersonaInput } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface ApiOptions {
  token: string
}

export async function getPersonas(
  options: ApiOptions & {
    persona_cluster?: string
    personality_type_16?: string
    disc_type?: 'D' | 'I' | 'S' | 'C'
    industry?: string
  }
): Promise<Persona[]> {
  const { token, persona_cluster, personality_type_16, disc_type, industry } = options

  const params = new URLSearchParams()
  if (persona_cluster) params.append('persona_cluster', persona_cluster)
  if (personality_type_16) params.append('personality_type_16', personality_type_16)
  if (disc_type) params.append('disc_type', disc_type)
  if (industry) params.append('industry', industry)

  const url = `${API_URL}/api/personas${params.toString() ? `?${params.toString()}` : ''}`

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to fetch personas')
  }
  return response.json()
}

export async function getPersona(id: string, options: ApiOptions): Promise<Persona> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/personas/${id}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to fetch persona')
  }
  return response.json()
}

export async function createPersona(data: CreatePersonaInput, options: ApiOptions): Promise<Persona> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/personas`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    throw new Error('Failed to create persona')
  }
  return response.json()
}

export async function deletePersona(id: string, options: ApiOptions): Promise<void> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/personas/${id}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to delete persona')
  }
}

/**
 * Return an existing persona generated for this lead (GET), or null if none.
 */
export async function getPersonaForLead(
  leadId: string,
  options: ApiOptions
): Promise<Persona | null> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/personas/for-lead/${leadId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (response.status === 404) {
    return null
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(text || 'Failed to load persona for lead')
  }
  return response.json()
}

export async function generatePersonaFromLead(
  leadId: string,
  options: ApiOptions & { useScoutingReport?: boolean; llmProvider?: 'openai' | 'gemini' }
): Promise<Persona> {
  const { token, useScoutingReport = true, llmProvider = 'openai' } = options

  const url = `${API_URL}/api/personas/from-lead/${leadId}?use_scouting_report=${useScoutingReport}&llm_provider=${llmProvider}`
  
  console.log(' Calling persona generation API:', url)

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  
  console.log(' Response status:', response.status, response.statusText)
  
  if (!response.ok) {
    // Try to get detailed error
    let errorDetail = 'Failed to generate persona'
    try {
      const errorData = await response.json()
      console.error(' Backend error response:', errorData)
      errorDetail = errorData.detail || JSON.stringify(errorData)
    } catch (parseError) {
      console.error(' Could not parse error response')
      const text = await response.text()
      console.error(' Raw error text:', text)
      errorDetail = text || 'Unknown error'
    }
    
    throw new Error(`Failed to generate persona: ${errorDetail}`)
  }
  
  const data = await response.json()
  console.log(' Persona generated successfully:', data.id)
  return data
}