/**
 * Personas API Client
 */
import { Persona, CreatePersonaInput } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export async function getPersonas(): Promise<Persona[]> {
  const response = await fetch(`${API_URL}/api/personas`)
  if (!response.ok) {
    throw new Error('Failed to fetch personas')
  }
  return response.json()
}

export async function getPersona(id: string): Promise<Persona> {
  const response = await fetch(`${API_URL}/api/personas/${id}`)
  if (!response.ok) {
    throw new Error('Failed to fetch persona')
  }
  return response.json()
}

export async function createPersona(data: CreatePersonaInput): Promise<Persona> {
  const response = await fetch(`${API_URL}/api/personas`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    throw new Error('Failed to create persona')
  }
  return response.json()
}

export async function deletePersona(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/personas/${id}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error('Failed to delete persona')
  }
}
