import { useEffect, useState } from 'react';
import { api, authFetch, getAuthToken } from '@/lib/api/authFetch';
import type { AttachResult, VisualAsset, VisualAssetKind, VisualHotspot } from './types';

const BASE = '/api/hatch/visual-assets';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function unwrap<T>(res: { data: T | null; error: string | null }): T {
  if (res.error || res.data == null) throw new Error(res.error || 'Request failed');
  return res.data;
}

export const visualAssetKeys = {
  all: ['visual-assets'] as const,
  list: (courseId?: string | null, kind?: VisualAssetKind) =>
    ['visual-assets', 'list', courseId ?? 'org', kind ?? 'all'] as const,
  one: (id: string) => ['visual-assets', 'one', id] as const,
};

export async function listVisualAssets(params: { courseId?: string | null; kind?: VisualAssetKind } = {}) {
  const q = new URLSearchParams();
  if (params.courseId) q.set('course_id', params.courseId);
  if (params.kind) q.set('kind', params.kind);
  const qs = q.toString();
  return unwrap(await api.get<{ assets: VisualAsset[] }>(`${BASE}${qs ? `?${qs}` : ''}`)).assets;
}

export async function getVisualAsset(id: string) {
  return unwrap(await api.get<VisualAsset>(`${BASE}/${id}`));
}

export async function createVisualAsset(body: {
  title: string;
  kind: VisualAssetKind;
  course_id?: string | null;
  source_text?: string;
}) {
  return unwrap(await api.post<VisualAsset>(BASE, body));
}

export async function updateVisualAsset(
  id: string,
  body: { title?: string; source_text?: string; hotspots?: VisualHotspot[] },
) {
  return unwrap(await api.patch<VisualAsset>(`${BASE}/${id}`, body));
}

export async function deleteVisualAsset(id: string) {
  unwrap(await api.delete<{ ok: boolean }>(`${BASE}/${id}`));
}

export async function uploadVisualMedia(id: string, files: File[]) {
  const form = new FormData();
  files.forEach((f) => form.append('files', f, f.name));
  return unwrap(
    await authFetch<VisualAsset>(`${BASE}/${id}/media`, {
      method: 'POST',
      body: form,
      timeoutMs: 10 * 60_000,
    }),
  );
}

export async function removeVisualMedia(id: string, name: string) {
  return unwrap(await api.delete<VisualAsset>(`${BASE}/${id}/media/${encodeURIComponent(name)}`));
}

export async function analyzeVisualAsset(id: string) {
  return unwrap(await api.post<VisualAsset>(`${BASE}/${id}/analyze`, {}, { timeoutMs: 3 * 60_000 }));
}

export async function approveVisualAsset(
  id: string,
  body: { mode: '3d' | 'images'; allow_rough_preview?: boolean },
) {
  return unwrap(await api.post<VisualAsset>(`${BASE}/${id}/approve`, body));
}

export async function linkVisualAsset(id: string, courseId: string, autoAttach = true) {
  return unwrap(
    await api.post<VisualAsset>(`${BASE}/${id}/link`, { course_id: courseId, auto_attach: autoAttach }),
  );
}

export async function attachVisualAsset(id: string, courseId: string, moduleId?: string | null) {
  return unwrap(
    await api.post<AttachResult>(`${BASE}/${id}/attach`, {
      course_id: courseId,
      module_id: moduleId ?? null,
    }),
  );
}

export async function detachVisualAsset(id: string, courseId: string) {
  return unwrap(await api.post<AttachResult>(`${BASE}/${id}/detach`, { course_id: courseId }));
}

export function visualAssetFileUrl(assetId: string, name: string): string {
  return `${API_URL}${BASE}/${assetId}/files/${encodeURIComponent(name)}`;
}

type FileState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error'; message: string };

/**
 * Asset files are org-private, so loaders (GLTFLoader, <img>) get an authenticated
 * blob URL. Revoked on unmount / change.
 */
export function useVisualAssetFile(assetId: string | null | undefined, name: string | null | undefined) {
  const [state, setState] = useState<FileState>({ status: 'idle' });
  useEffect(() => {
    if (!assetId || !name) {
      setState({ status: 'idle' });
      return undefined;
    }
    let cancelled = false;
    let objectUrl = '';
    setState({ status: 'loading' });
    void (async () => {
      try {
        const token = await getAuthToken();
        const res = await fetch(visualAssetFileUrl(assetId, name), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(`Could not load file (${res.status})`);
        objectUrl = URL.createObjectURL(await res.blob());
        if (cancelled) URL.revokeObjectURL(objectUrl);
        else setState({ status: 'ready', url: objectUrl });
      } catch (err) {
        if (!cancelled) {
          setState({ status: 'error', message: err instanceof Error ? err.message : 'Load failed' });
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [assetId, name]);
  return state;
}
