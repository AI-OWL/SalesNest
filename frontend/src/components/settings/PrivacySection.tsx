'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, Loader2, Trash2 } from 'lucide-react';
import { api, getAuthToken } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import { isLocalMode } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const LS_KEY = 'sn-privacy-settings';

type PrivacyPayload = {
  store_transcripts: boolean;
  share_analytics: boolean;
};

function readLocalPrivacy(): PrivacyPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const s = localStorage.getItem(LS_KEY);
    if (!s) return null;
    const o = JSON.parse(s) as unknown;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const r = o as Record<string, unknown>;
    return {
      store_transcripts: r.store_transcripts !== false,
      share_analytics: r.share_analytics !== false,
    };
  } catch {
    return null;
  }
}

function writeLocalPrivacy(p: PrivacyPayload) {
  localStorage.setItem(LS_KEY, JSON.stringify(p));
}

function PushToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
      <div className="flex-1 min-w-0 pr-4">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {description ? <p className="text-xs text-muted-foreground mt-0.5">{description}</p> : null}
      </div>
      <div className="shrink-0">
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={checked ? `${label}: on` : `${label}: off`}
          onClick={() => onChange(!checked)}
          className={cn(
            'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
            checked ? 'bg-[color:var(--blue)]' : 'bg-muted',
          )}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
              checked ? 'translate-x-6' : 'translate-x-1',
            )}
          />
        </button>
      </div>
    </div>
  );
}

export function SettingsPrivacySection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [exportLoading, setExportLoading] = useState(false);
  const [deleteHistoryConfirm, setDeleteHistoryConfirm] = useState('');
  const [showDeleteHistoryModal, setShowDeleteHistoryModal] = useState(false);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [storeTranscripts, setStoreTranscripts] = useState(true);
  const [shareAnalytics, setShareAnalytics] = useState(true);

  const persistPrivacy = useCallback(
    async (next: PrivacyPayload) => {
      if (isLocalMode) {
        writeLocalPrivacy(next);
        return;
      }
      const { error } = await api.patch<{ ok?: boolean }>('/api/settings/privacy', next);
      if (error) showToast(error, 'error');
    },
    [showToast]
  );

  useEffect(() => {
    const load = async () => {
      if (isLocalMode) {
        const local = readLocalPrivacy();
        setStoreTranscripts(local?.store_transcripts ?? true);
        setShareAnalytics(local?.share_analytics ?? true);
        return;
      }
      const { data } = await api.get<{ privacy?: Partial<PrivacyPayload> }>('/api/settings/privacy');
      if (data?.privacy) {
        setStoreTranscripts(data.privacy.store_transcripts !== false);
        setShareAnalytics(data.privacy.share_analytics !== false);
      }
    };
    void load();
  }, []);

  const handleExport = async () => {
    if (isLocalMode) {
      showToast('Data export requires a signed-in account (not available in local dev mode).', 'error');
      return;
    }
    setExportLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        showToast('Sign in to download your data.', 'error');
        return;
      }
      const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${base}/api/settings/export-data`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        let msg = `Export failed (${res.status})`;
        try {
          const j = (await res.json()) as { detail?: unknown };
          if (typeof j?.detail === 'string') msg = j.detail;
          else if (Array.isArray(j?.detail))
            msg = j.detail.map((e: { msg?: string }) => e.msg || JSON.stringify(e)).join('; ');
        } catch {
          /* ignore */
        }
        showToast(msg, 'error');
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const quoted = /filename="([^"]+)"/i.exec(cd);
      const plain = /filename=([^;\s]+)/i.exec(cd);
      const rawName = quoted?.[1] ?? plain?.[1]?.replace(/"/g, '');
      const filename =
        rawName ||
        `salesnest-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Your data export has been downloaded.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Export failed.', 'error');
    } finally {
      setExportLoading(false);
    }
  };

  const onStoreTranscripts = (v: boolean) => {
    setStoreTranscripts(v);
    void persistPrivacy({ store_transcripts: v, share_analytics: shareAnalytics });
  };

  const onShareAnalytics = (v: boolean) => {
    setShareAnalytics(v);
    void persistPrivacy({ store_transcripts: storeTranscripts, share_analytics: v });
  };

  const confirmDeleteHistory = async () => {
    setDeletingHistory(true);
    const { error } = await api.delete<{ ok?: boolean }>('/api/settings/history');
    setDeletingHistory(false);
    if (error) {
      showToast(error, 'error');
      return;
    }
    showToast('History deleted.');
    setShowDeleteHistoryModal(false);
    setDeleteHistoryConfirm('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Privacy & Data</h1>
        <p className="text-muted-foreground mt-1">Control your data and privacy preferences.</p>
      </div>
      <div className="h-px bg-border" />

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Download className="w-4 h-4 shrink-0 text-[color:var(--blue)]" />
            Export My Data
          </CardTitle>
          <CardDescription>Download a complete copy of your SalesNest data</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Downloads a JSON file with your profile, training sessions (transcripts and scores), leads (including
            scouting reports when present), personas used in training, skill scores, gamification, report cards, and
            related coaching data. Large accounts may take a few seconds.
          </p>
          <Button
            type="button"
            variant="outline"
            className="rounded-lg gap-2"
            onClick={() => void handleExport()}
            disabled={exportLoading}
          >
            {exportLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Preparing export...
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-[color:var(--blue)]" />
                Export All Data
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Call Recordings</CardTitle>
          <CardDescription>Control how your call transcripts are stored</CardDescription>
        </CardHeader>
        <CardContent>
          <PushToggleRow
            label="Store call transcripts"
            description="Keep transcripts for review and coaching"
            checked={storeTranscripts}
            onChange={onStoreTranscripts}
          />
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base">Analytics</CardTitle>
        </CardHeader>
        <CardContent>
          <PushToggleRow
            label="Share usage analytics"
            description="Anonymous data that helps us improve SalesNest. Never sold."
            checked={shareAnalytics}
            onChange={onShareAnalytics}
          />
        </CardContent>
      </Card>

      <Card className="border-destructive/30 bg-destructive/5 shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-destructive tracking-tight flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Danger Zone
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl border border-border bg-card">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Delete All Call History</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Permanently remove all training sessions and transcripts
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="rounded-lg gap-2 shrink-0"
              onClick={() => setShowDeleteHistoryModal(true)}
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={showDeleteHistoryModal} onOpenChange={setShowDeleteHistoryModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete All History</DialogTitle>
            <DialogDescription>
              This will permanently delete all your training sessions, transcripts, and scores.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <p className="text-sm text-muted-foreground">
              Type <strong className="text-foreground">DELETE</strong> to confirm:
            </p>
            <Input value={deleteHistoryConfirm} onChange={(e) => setDeleteHistoryConfirm(e.target.value)} className={SETTINGS_INPUT_CLASS} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowDeleteHistoryModal(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="gap-2"
              disabled={deleteHistoryConfirm !== 'DELETE' || deletingHistory}
              onClick={() => void confirmDeleteHistory()}
            >
              {deletingHistory ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  Deleting...
                </>
              ) : (
                'Delete All History'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
