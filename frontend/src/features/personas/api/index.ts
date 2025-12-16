/**
 * Personas API Client
 */
import { Persona, CreatePersonaInput } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface ApiOptions {
  token: string
}

export async function getPersonas(options: ApiOptions): Promise<Persona[]> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/personas`, {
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
