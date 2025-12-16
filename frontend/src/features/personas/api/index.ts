/**
 * Personas API Client
 *
 * All functions require authentication token.
 * Uses centralized auth-aware fetch for consistent token handling.
 */
import { Persona, CreatePersonaInput } from '@/types'
import { api } from '@/lib/api'

/**
 * Required options for all API calls
 */
interface ApiOptions {
  /** Authentication token - required for all calls */
  token: string
}

/**
 * Get all available personas
 */
export async function getPersonas(options: ApiOptions): Promise<Persona[]> {
  const { data, error } = await api.get<Persona[]>('/api/personas')

  if (error) {
    throw new Error(error)
  }

  return data || []
}

/**
 * Get a specific persona by ID
 */
export async function getPersona(id: string, options: ApiOptions): Promise<Persona> {
  const { data, error } = await api.get<Persona>(`/api/personas/${id}`)

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Persona not found')
  }

  return data
}

/**
 * Create a new persona
 */
export async function createPersona(
  personaData: CreatePersonaInput,
  options: ApiOptions
): Promise<Persona> {
  const { data, error } = await api.post<Persona>('/api/personas', personaData)

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Failed to create persona')
  }

  return data
}

/**
 * Delete a persona by ID
 */
export async function deletePersona(id: string, options: ApiOptions): Promise<void> {
  const { error } = await api.delete(`/api/personas/${id}`)

  if (error) {
    throw new Error(error)
  }
}
