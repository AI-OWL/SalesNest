'use client';

import * as React from 'react';

import type { UploadedFile } from '@/components/ui/file-upload-card';
import { FileUploadCard } from '@/components/ui/file-upload-card';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';

type DocumentsDnaUploadCardProps = {
  disabled?: boolean;
  onExtracted?: () => void;
  className?: string;
};

export function DocumentsDnaUploadCard({ disabled, onExtracted, className }: DocumentsDnaUploadCardProps) {
  const [files, setFiles] = React.useState<UploadedFile[]>([]);

  const runUpload = React.useCallback(
    async (item: UploadedFile) => {
      const tick = window.setInterval(() => {
        setFiles((prev) =>
          prev.map((x) =>
            x.id === item.id && x.status === 'uploading'
              ? { ...x, progress: Math.min(94, x.progress + 14) }
              : x,
          ),
        );
      }, 200);

      const { data, error } = await uploadCompanyDocument(item.file);
      window.clearInterval(tick);

      setFiles((prev) =>
        prev.map((x) => {
          if (x.id !== item.id) return x;
          if (error || !data?.extracted_text) return { ...x, status: 'error', progress: 0 };
          return { ...x, status: 'completed', progress: 100 };
        }),
      );
      if (!error && data?.extracted_text) onExtracted?.();
    },
    [onExtracted],
  );

  const handleFilesChange = React.useCallback(
    (incoming: File[]) => {
      if (disabled) return;
      const stamp = Date.now();
      const next: UploadedFile[] = incoming.map((file, i) => ({
        id: `${file.name}-${stamp}-${i}-${Math.random().toString(16).slice(2)}`,
        file,
        progress: 0,
        status: 'uploading' as const,
      }));
      setFiles((prev) => [...prev, ...next]);
      for (const uf of next) {
        void runUpload(uf);
      }
    },
    [disabled, runUpload],
  );

  const handleRemove = React.useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  return (
    <FileUploadCard
      className={className}
      files={files}
      onFilesChange={handleFilesChange}
      onFileRemove={handleRemove}
    />
  );
}
