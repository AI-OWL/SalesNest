import { api, type AuthFetchOptions } from '@/lib/api/authFetch';

function v1Path(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return normalized.startsWith('/api/v1') ? normalized : `/api/v1${normalized}`;
}

async function unwrap<T>(promise: ReturnType<typeof api.get<T>>): Promise<T> {
  const { data, error, status } = await promise;
  if (error || data == null) {
    throw new Error(error ?? `Request failed (${status})`);
  }
  return data;
}

export const platformOpsApi = {
  get<T>(path: string, options?: AuthFetchOptions) {
    return unwrap<T>(api.get<T>(v1Path(path), options));
  },
  post<T>(path: string, body?: unknown, options?: AuthFetchOptions) {
    return unwrap<T>(api.post<T>(v1Path(path), body, options));
  },
  patch<T>(path: string, body?: unknown, options?: AuthFetchOptions) {
    return unwrap<T>(api.patch<T>(v1Path(path), body, options));
  },
  delete<T>(path: string, options?: AuthFetchOptions) {
    return unwrap<T>(api.delete<T>(v1Path(path), options));
  },
};
