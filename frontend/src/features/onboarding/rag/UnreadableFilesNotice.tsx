'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { RagUnreadableFile } from '@/features/onboarding/rag/onboardingRagApi';

const SUPPORT_HREF = 'mailto:info@salesnest.org?subject=Support';
const ACK_STORAGE_PREFIX = 'sn-onb-unreadable-ack:';

function formatLabels(files: RagUnreadableFile[]): string {
  const labels = new Set<string>();
  for (const f of files) {
    const ext = f.filename.split('.').pop()?.toLowerCase() ?? '';
    if (['ppt', 'pptx'].includes(ext)) labels.add('PowerPoint');
    else if (['xls', 'xlsx'].includes(ext)) labels.add('Excel');
    else if (['html', 'htm'].includes(ext)) labels.add('HTML');
    else if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'tif'].includes(ext)) labels.add('images');
    else if (ext) labels.add(ext.toUpperCase());
  }
  return Array.from(labels).join(', ');
}

function ackKey(files: RagUnreadableFile[]): string {
  return ACK_STORAGE_PREFIX + files.map((f) => f.filename).sort().join('|');
}

function readAck(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

type Props = {
  files: RagUnreadableFile[];
  className?: string;
};

/**
 * Names every uploaded file that contributed nothing to Company Information. Stays fully
 * expanded until acknowledged, then collapses to a one-line reminder; it never disappears
 * while unread files exist, because they directly affect the completeness score.
 */
export function UnreadableFilesNotice({ files, className }: Props) {
  const key = useMemo(() => ackKey(files), [files]);
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    setAcknowledged(readAck(key));
  }, [key]);

  if (files.length === 0) return null;

  const environment = files.filter((f) => f.status === 'unreadable_environment');
  const failed = files.filter((f) => f.status === 'read_failed');
  const count = files.length;
  const fileWord = count === 1 ? 'file' : 'files';

  const acknowledge = () => {
    setAcknowledged(true);
    try {
      window.sessionStorage.setItem(key, '1');
    } catch {
      // Private mode: acknowledgement lasts for this render tree only.
    }
  };

  if (acknowledged) {
    return (
      <div
        role="status"
        className={cn(
          'flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.04] px-4 py-2 text-sn-xs text-[color:var(--t2)]',
          className,
        )}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden />
        <span className="min-w-0 truncate">
          {count} {fileWord} not read and not counted:{' '}
          {files.map((f) => f.filename).join(', ')}
        </span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border border-amber-500/25 bg-amber-500/[0.04] px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--t2)]',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-medium text-[color:var(--t1)]">
            We couldn&apos;t read {count} {fileWord}
            {environment.length > 0 ? ` (${formatLabels(environment)})` : ''}.
          </p>
          {environment.length > 0 ? (
            <p>
              This environment doesn&apos;t support those formats right now. Convert to PDF, or{' '}
              <a href={SUPPORT_HREF} className="font-medium text-[color:var(--onb-blue)] underline underline-offset-2">
                contact support
              </a>
              , to include this content.
            </p>
          ) : null}
          {failed.length > 0 ? (
            <p>
              {environment.length > 0 ? 'Some files' : 'These files'} opened but had no readable
              text (for example, a scanned PDF). Re-export with selectable text or add a note instead.
            </p>
          ) : null}
          <ul className="list-disc space-y-0.5 pl-5 text-sn-xs">
            {files.map((f) => (
              <li key={f.filename}>
                <span className="font-medium text-[color:var(--t1)]">{f.filename}</span>
                {' — '}
                {f.reason}
              </li>
            ))}
          </ul>
          <p className="text-sn-xs text-[color:var(--t3)]">
            These files don&apos;t count toward your Company Information score.
          </p>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={acknowledge}>
              I understand
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
