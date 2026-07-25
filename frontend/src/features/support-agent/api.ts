import { api } from '@/lib/api/authFetch'

export type SupportPriority = 'P0' | 'P1' | 'P2' | 'P3'

export type SupportCitation = {
  source: string
  title: string
}

export type SupportTicket = {
  id: string
  priority: SupportPriority
  summary: string
  jira_key?: string | null
  jira_url?: string | null
  slack_notified: boolean
}

export type SupportChatResponse = {
  conversation_id: string
  reply: string
  intent: string
  citations: SupportCitation[]
  suggested_actions: string[]
  ticket?: SupportTicket | null
}

export async function postSupportChat(body: {
  message: string
  conversation_id?: string | null
  create_ticket?: boolean
  priority?: SupportPriority
  ticket_summary?: string
}): Promise<{ data: SupportChatResponse | null; error: string | null }> {
  const { data, error } = await api.post<SupportChatResponse>('/api/support/chat', body)
  return { data: data ?? null, error: error ?? null }
}

export async function postSupportTicket(body: {
  conversation_id?: string | null
  summary: string
  description: string
  priority: SupportPriority
}): Promise<{ data: SupportTicket | null; error: string | null }> {
  const { data, error } = await api.post<SupportTicket>('/api/support/tickets', body)
  return { data: data ?? null, error: error ?? null }
}
