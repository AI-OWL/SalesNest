import { useAuthStore } from '@/store/authStore'

/**
 * Next.js routes under `/api/modules/[id]` that call `proxyNotificationRequest` require
 * `Authorization: Bearer …` on the incoming request (see `proxyToBackend.ts`).
 */
export async function getModuleProxyAuthHeaders(
  init?: Record<string, string>,
): Promise<Record<string, string>> {
  const token = await useAuthStore.getState().getToken()
  const headers: Record<string, string> = { ...init }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}
