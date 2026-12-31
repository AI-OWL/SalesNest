'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CoachingHeader } from '@/features/call-review/ui';
import { samePortalHref } from '@/features/admin-portal/routes';
import { ArrowLeft } from 'lucide-react';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { Button } from '@/components/ui/button';
import { FileUploadCard, type UploadedFile } from '@/components/ui/file-upload-card';
import { CallAnalysisHistory } from '@/features/training/CallAnalysisHistory';
import { TRAINING_FOCUS_PILL_ACTIVE, TRAINING_FOCUS_PILL_IDLE } from '@/features/training/trainingHubUi';
import { HATCH_ERROR_ALERT_BANNER_CLASS } from '@/components/hatch/hatchUiTokens';
import { authFetch } from '@/lib/api/authFetch';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useAuthRole, useAuthRoleReady } from '@/lib/auth/useAuthRole';
import { cn } from '@/lib/utils';

type SpeakerHit = {
  name: string;
  turns: number;
  sample: string;
};

type TranscriptPreview = {
  format: 'speakers' | 'unlabeled';
  speakers: SpeakerHit[];
  suggested_rep_speaker: string | null;
  turn_count: number;
  word_count: number;
  transcript_text?: string;
  needs_rep_speaker?: boolean;
  session_id?: string | null;
};

const ACCEPT = '.txt,.vtt,.srt,.md,.pdf,.docx,text/plain,application/pdf';

export default function AnalyzeCallPage() {
  const router = useRouter();
  const inPortal = usePathname() === '/admin/calls/upload';
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<'new' | 'history'>(searchParams.get('tab') === 'history' ? 'history' : 'new');
  const role = useAuthRole();
  const roleReady = useAuthRoleReady();
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readPulse = useRef<ReturnType<typeof setInterval> | null>(null);

  const [transcript, setTranscript] = useState('');
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const [title, setTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [preview, setPreview] = useState<TranscriptPreview | null>(null);
  const [repSpeaker, setRepSpeaker] = useState('');
  const [reading, setReading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(searchParams.get('tab') === 'history' ? 'history' : 'new');
  }, [searchParams]);

  useEffect(() => {
    if (!roleReady || !role) return;
    if (role !== 'salesrep' && role !== 'admin') router.replace(defaultAppHomeForRole(role));
  }, [role, roleReady, router]);

  useEffect(() => {
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
      if (readPulse.current) clearInterval(readPulse.current);
    };
  }, []);

  const applyPreview = (data: TranscriptPreview) => {
    setPreview(data);
    const suggested = data.suggested_rep_speaker || '';
    setRepSpeaker((current) => {
      if (current && data.speakers.some((speaker) => speaker.name === current)) return current;
      return suggested;
    });
  };

  const readText = (value: string) => {
    const words = value.trim().split(/\s+/).filter(Boolean).length;
    if (words < 40) {
      setPreview(null);
      return;
    }
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(async () => {
      setReading(true);
      const res = await authFetch<TranscriptPreview>('/api/training/transcript-analysis/preview', {
        method: 'POST',
        body: JSON.stringify({ transcript_text: value }),
      });
      setReading(false);
      if (res.error || !res.data) {
        setPreview(null);
        return;
      }
      applyPreview(res.data);
    }, 400);
  };

  const onTranscriptChange = (value: string) => {
    setTranscript(value);
    setError(null);
    readText(value);
  };

  const markUpload = (id: string, patch: Partial<UploadedFile>) => {
    setUploads((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const id = `${file.name}-${Date.now()}`;
    setError(null);
    setReading(true);
    setUploads([{ id, file, progress: 8, status: 'uploading' }]);
    if (readPulse.current) clearInterval(readPulse.current);
    readPulse.current = setInterval(() => {
      setUploads((current) =>
        current.map((item) =>
          item.id === id && item.status === 'uploading'
            ? { ...item, progress: Math.min(item.progress + 8, 92) }
            : item,
        ),
      );
    }, 160);
    const form = new FormData();
    form.append('file', file);
    const res = await authFetch<TranscriptPreview>('/api/training/transcript-analysis/preview-file', {
      method: 'POST',
      body: form,
      timeoutMs: 60_000,
    });
    if (readPulse.current) clearInterval(readPulse.current);
    setReading(false);
    if (res.error || !res.data?.transcript_text) {
      markUpload(id, { progress: 100, status: 'error' });
      setError(res.error || 'We could not read that file.');
      setPreview(null);
      return;
    }
    markUpload(id, { progress: 100, status: 'completed' });
    setTranscript(res.data.transcript_text);
    applyPreview(res.data);
  };

  const removeUpload = (id: string) => {
    setUploads((current) => current.filter((item) => item.id !== id));
    setTranscript('');
    setPreview(null);
    setError(null);
  };

  const needsChoice = Boolean(preview && preview.format === 'speakers' && preview.speakers.length > 1 && !repSpeaker);

  const analyze = async () => {
    setError(null);
    if (needsChoice) {
      setError('Choose which speaker is you so the review scores your lines.');
      return;
    }
    setSubmitting(true);
    const res = await authFetch<TranscriptPreview>('/api/training/transcript-analysis', {
      method: 'POST',
      timeoutMs: 120_000,
      body: JSON.stringify({
        transcript_text: transcript,
        title: title.trim() || undefined,
        customer_name: customerName.trim() || undefined,
        rep_speaker: repSpeaker || undefined,
      }),
    });
    setSubmitting(false);
    if (res.error || !res.data) {
      setError(res.error || 'Analysis could not start.');
      return;
    }
    if (res.data.needs_rep_speaker) {
      applyPreview(res.data);
      setError('Choose which speaker is you so the review scores your lines.');
      return;
    }
    if (!res.data.session_id) {
      setError('Analysis could not start.');
      return;
    }
    router.push(
      `/training/${res.data.session_id}/results?return_to=${encodeURIComponent('/training/analyze')}`,
    );
  };

  const speakers = preview?.format === 'speakers' ? preview.speakers : [];
  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;
  const tooShort = wordCount < 40;

  if (!roleReady || !role || (role !== 'salesrep' && role !== 'admin')) {
    return (
      <HatchLearnDashboardShell innerClassName="py-10">
        <RouteMorphLoading label="Loading call analysis" variant="embedded" />
      </HatchLearnDashboardShell>
    );
  }

  const fieldClass =
    'h-11 w-full rounded-xl bg-[color:var(--bg)] px-3 text-sn-base text-[color:var(--t1)] outline-none ring-1 ring-[color:var(--line2)] placeholder:text-[color:var(--t3)] focus:ring-[color:var(--blue)]';

  return (
    <HatchLearnDashboardShell innerClassName={inPortal ? 'px-4 sm:px-7' : undefined}>
      {inPortal ? <div className="sn-coaching -mb-3.5"><CoachingHeader title="Analyze a real call" /></div> : null}
      <div className="sn-dashboard-readable w-full space-y-8 pb-16">
        {inPortal ? (
          <div>
            <Link href="/admin/calls" className="inline-flex items-center gap-1.5 text-sn-sm font-medium text-[color:var(--t2)] hover:text-[color:var(--blue)]">
              <ArrowLeft className="size-3.5" aria-hidden />
              Real Calls
            </Link>
            <h2 className="mt-2 text-[16px] font-medium text-[color:var(--t1)]">Analyze a real call</h2>
            <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">Drop the transcript. Hatch reads the whole call, then gives you the same review as a practice session.</p>
          </div>
        ) : (
        <RepPageHeader
          roleLabel="Training"
          pageTitle="Analyze a real call"
          subtitle="Drop the transcript. Hatch reads the whole call, then gives you the same review as a practice session."
          belowSubtitle={
            <Link
              href="/training"
              className="inline-flex items-center gap-1.5 text-sn-sm font-medium text-[color:var(--t2)] hover:text-[color:var(--blue)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Training Hub
            </Link>
          }
        />
        )}

        <div className="flex gap-2" role="tablist" aria-label="Call analysis">
          {([
            ['new', 'New analysis'],
            ['history', 'History'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id);
                router.replace(samePortalHref(id === 'history' ? '/training/analyze?tab=history' : '/training/analyze'));
              }}
              className={cn(
                'h-8 rounded-full px-3 text-sn-sm font-semibold',
                tab === id ? TRAINING_FOCUS_PILL_ACTIVE : TRAINING_FOCUS_PILL_IDLE,
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'history' ? (
          <CallAnalysisHistory
            returnTo="/training/analyze?tab=history"
            onStartNew={() => {
              setTab('new');
              router.replace(samePortalHref('/training/analyze'));
            }}
          />
        ) : (
        <div className="space-y-4">
          <FileUploadCard
            className="max-w-none"
            files={uploads}
            multiple={false}
            accept={ACCEPT}
            title="Upload the call"
            description="Drop a transcript file, or paste the text below."
            formatsLabel="txt, vtt, srt, pdf, or docx, up to 10 MB."
            onFilesChange={(selected) => void onFile(selected[0])}
            onFileRemove={removeUpload}
          >
            <label className="block">
              <span className="mb-1.5 block text-sn-sm font-medium text-[color:var(--t2)]">Or paste the transcript</span>
              <textarea
                value={transcript}
                onChange={(event) => onTranscriptChange(event.target.value)}
                rows={10}
                placeholder={'You: Thanks for taking the time today.\nCustomer: Sure, what is this about?'}
                className="w-full resize-y rounded-xl border border-[color:var(--line2)] bg-[color:var(--bg)] px-4 py-3 text-sn-base leading-relaxed text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]"
              />
            </label>
            <div className="mt-2 flex min-h-5 items-center justify-between gap-3 text-sn-xs text-[color:var(--t3)]">
              <span>
                {reading
                  ? 'Reading speakers…'
                  : preview?.format === 'unlabeled'
                    ? 'No names found. Label lines You: and Customer:, or Hatch will split them.'
                    : wordCount > 0 && tooShort
                      ? 'Add a bit more of the call before analyzing.'
                      : 'Speaker names like You: and Customer: give a cleaner review.'}
              </span>
              {wordCount > 0 ? <span className="shrink-0 tabular-nums">{wordCount} words</span> : null}
            </div>
          </FileUploadCard>

          <form
            className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]"
            onSubmit={(event) => {
              event.preventDefault();
              void analyze();
            }}
          >
            <div className="border-b border-[color:var(--line2)] px-6 py-5 sm:px-7">
              <h2 className="text-sn-base font-bold tracking-[-0.02em] text-[color:var(--t1)]">Call details</h2>
              <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                Name the review so you can find it later. You can rename it from History.
              </p>
            </div>

            <div className="grid gap-4 px-6 py-5 sm:grid-cols-2 sm:px-7">
              <label className="block">
                <span className="mb-1.5 block text-sn-sm font-medium text-[color:var(--t1)]">Call name</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Discovery with Northwind"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sn-sm font-medium text-[color:var(--t1)]">
                  Customer <span className="font-normal text-[color:var(--t3)]">optional</span>
                </span>
                <input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Jordan Lee"
                  className={fieldClass}
                />
              </label>

              {speakers.length > 0 ? (
                <fieldset className="sm:col-span-2">
                  <legend className="mb-1.5 text-sn-sm font-medium text-[color:var(--t1)]">Your lines</legend>
                  <p className="mb-2 text-sn-xs text-[color:var(--t3)]">
                    Pick the speaker Hatch should score.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {speakers.map((speaker) => {
                      const selected = repSpeaker === speaker.name;
                      return (
                        <label
                          key={speaker.name}
                          className={cn(
                            'cursor-pointer rounded-full px-3 py-1.5 text-sn-sm font-medium ring-1 ring-inset',
                            selected
                              ? 'bg-[color:var(--blue)] text-white ring-transparent'
                              : 'bg-[color:var(--bg)] text-[color:var(--t1)] ring-[color:var(--line2)]',
                          )}
                        >
                          <input
                            type="radio"
                            name="rep-speaker"
                            className="sr-only"
                            checked={selected}
                            onChange={() => setRepSpeaker(speaker.name)}
                          />
                          {speaker.name}
                          <span className="ml-1.5 font-normal opacity-80">{speaker.turns}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ) : null}
            </div>

            {error ? (
              <p className={cn(HATCH_ERROR_ALERT_BANNER_CLASS, 'mx-6 mb-4 sm:mx-7')} role="alert">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col gap-3 border-t border-[color:var(--line2)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <p className="text-sn-xs leading-relaxed text-[color:var(--t3)]">
                You get scores, what happened, lines to say instead, and a PDF.
              </p>
              <Button
                type="submit"
                disabled={submitting || reading || needsChoice || tooShort}
                className="h-11 shrink-0 rounded-lg bg-[color:var(--blue)] px-5 text-sn-base font-semibold text-white hover:bg-[color:var(--blue-h)] sm:min-w-[11rem]"
              >
                {submitting ? 'Starting analysis…' : 'Analyze this call'}
              </Button>
            </div>
          </form>
        </div>
        )}
      </div>
    </HatchLearnDashboardShell>
  );
}
