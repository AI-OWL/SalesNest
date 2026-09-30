'use client';

import * as React from 'react';
import { UploadCloud, X, CheckCircle2, Trash2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

export interface UploadedFile {
  id: string;
  file: File;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
}

interface FileUploadCardProps extends React.HTMLAttributes<HTMLDivElement> {
  files: UploadedFile[];
  onFilesChange: (files: File[]) => void;
  onFileRemove: (id: string) => void;
  onClose?: () => void;
  accept?: string;
  multiple?: boolean;
  title?: string;
  description?: string;
  formatsLabel?: string;
}

export const FileUploadCard = React.forwardRef<HTMLDivElement, FileUploadCardProps>(
  (
    {
      className,
      files = [],
      onFilesChange,
      onFileRemove,
      onClose,
      accept,
      multiple = true,
      title = 'Upload files',
      description = 'Select and upload the files of your choice',
      formatsLabel = 'JPEG, PNG, PDF, and MP4 formats, up to 50 MB.',
      children,
      onDrag: _htmlOnDrag,
      onDragStart: _htmlOnDragStart,
      onDragEnd: _htmlOnDragEnd,
      onAnimationStart: _htmlOnAnimationStart,
      ...props
    },
    ref,
  ) => {
    const [isDragging, setIsDragging] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const handleDragEnter = (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(true);
    };

    const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
    };

    const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
      const droppedFiles = Array.from(event.dataTransfer.files);
      if (droppedFiles.length > 0) onFilesChange(multiple ? droppedFiles : droppedFiles.slice(0, 1));
    };

    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(event.target.files || []);
      if (selectedFiles.length > 0) onFilesChange(multiple ? selectedFiles : selectedFiles.slice(0, 1));
      event.target.value = '';
    };

    const formatFileSize = (bytes: number) => {
      if (bytes === 0) return '0 KB';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
    };

    const badge = (file: File) => {
      const ext = file.name.split('.').pop()?.slice(0, 4).toUpperCase();
      if (ext && ext !== file.name.toUpperCase()) return ext;
      return file.type.split('/')[1]?.toUpperCase().substring(0, 4) || 'FILE';
    };

    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className={cn(
          'w-full rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm',
          className,
        )}
        {...props}
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="flex size-12 items-center justify-center rounded-full bg-[color:var(--s3)]">
                <UploadCloud className="size-6 text-[color:var(--t2)]" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-[color:var(--t1)]">{title}</h3>
                <p className="mt-1 text-sm text-[color:var(--t2)]">{description}</p>
              </div>
            </div>
            {onClose ? (
              <Button variant="ghost" size="icon" className="size-8 rounded-full" onClick={onClose}>
                <X className="size-4" />
              </Button>
            ) : null}
          </div>

          <div
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'mt-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors duration-200',
              isDragging
                ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]'
                : 'border-[color:var(--line2)] hover:border-[color:var(--blue)]',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple={multiple}
              accept={accept}
              className="hidden"
              onChange={handleFileSelect}
            />
            <UploadCloud className="mb-4 size-10 text-[color:var(--t3)]" />
            <p className="font-semibold text-[color:var(--t1)]">Choose a file or drag and drop it here.</p>
            <p className="mt-1 text-xs text-[color:var(--t3)]">{formatsLabel}</p>
            <Button variant="outline" size="sm" className="pointer-events-none mt-4">
              Browse file
            </Button>
          </div>

          {children ? <div className="mt-4">{children}</div> : null}
        </div>

        {files.length > 0 ? (
          <div className="border-t border-[color:var(--line2)] p-6">
            <ul className="space-y-4">
              <AnimatePresence>
                {files.map((file) => (
                  <motion.li
                    key={file.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    layout
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[color:var(--s3)] text-sn-xs font-bold text-[color:var(--t2)]">
                        {badge(file.file)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="max-w-[150px] truncate text-sm font-medium text-[color:var(--t1)] sm:max-w-xs">
                          {file.file.name}
                        </p>
                        <div className="text-xs text-[color:var(--t3)]">
                          {file.status === 'uploading' ? (
                            <span>
                              {formatFileSize((file.file.size * file.progress) / 100)} of {formatFileSize(file.file.size)}
                            </span>
                          ) : (
                            <span>{formatFileSize(file.file.size)}</span>
                          )}
                          <span className="mx-1">•</span>
                          <span
                            className={cn(
                              file.status === 'uploading' && 'text-[color:var(--blue)]',
                              file.status === 'completed' && 'text-emerald-600 dark:text-emerald-400',
                              file.status === 'error' && 'text-red-600 dark:text-red-300',
                            )}
                          >
                            {file.status === 'uploading'
                              ? 'Reading…'
                              : file.status === 'error'
                                ? 'Could not read'
                                : 'Ready'}
                          </span>
                        </div>
                        {file.status === 'uploading' ? (
                          <Progress value={file.progress} className="mt-1 h-1.5" />
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {file.status === 'completed' ? (
                        <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
                      ) : null}
                      {file.status === 'error' ? <AlertCircle className="size-5 text-red-600 dark:text-red-300" /> : null}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        onClick={() => onFileRemove(file.id)}
                      >
                        {file.status === 'completed' ? <Trash2 className="size-4" /> : <X className="size-4" />}
                      </Button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        ) : null}
      </motion.div>
    );
  },
);
FileUploadCard.displayName = 'FileUploadCard';
