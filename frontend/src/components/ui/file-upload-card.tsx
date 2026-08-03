"use client";

import * as React from "react";
import { UploadCloud, X, CheckCircle2, Trash2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export interface UploadedFile {
  id: string;
  file: File;
  progress: number;
  status: "uploading" | "completed" | "error";
}

export interface FileUploadCardProps extends React.HTMLAttributes<HTMLDivElement> {
  files: UploadedFile[];
  onFilesChange: (files: File[]) => void;
  onFileRemove: (id: string) => void;
  onClose?: () => void;
}

export const FileUploadCard = React.forwardRef<HTMLDivElement, FileUploadCardProps>(
  ({ className, files = [], onFilesChange, onFileRemove, onClose, ...props }, ref) => {
    const [isDragging, setIsDragging] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const droppedFiles = Array.from(e.dataTransfer.files);
      if (droppedFiles.length > 0) {
        onFilesChange(droppedFiles);
      }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(e.target.files || []);
      if (selectedFiles.length > 0) {
        onFilesChange(selectedFiles);
      }
    };

    const triggerFileSelect = () => fileInputRef.current?.click();

    const formatFileSize = (bytes: number) => {
      if (bytes === 0) return "0 KB";
      const k = 1024;
      const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
    };

    const cardVariants = {
      hidden: { opacity: 0, y: 20 },
      visible: { opacity: 1, y: 0 },
    };

    const fileItemVariants = {
      hidden: { opacity: 0, x: -12 },
      visible: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: 12 },
    };

    const handleDropZoneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        triggerFileSelect();
      }
    };

    return (
      <div ref={ref} className={cn("w-full max-w-lg text-card-foreground", className)} {...props}>
        <motion.div
          variants={cardVariants}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.28 }}
          className="rounded-xl border border-border bg-card shadow-sm"
        >
          <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted">
                <UploadCloud className="h-6 w-6 text-muted-foreground" aria-hidden />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-foreground sm:text-lg">
                  Upload files
                </h3>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                  Drag in playbooks or one-pagers , we extract text for Company DNA
                </p>
              </div>
            </div>
            {onClose ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="shrink-0 rounded-full"
                onClick={onClose}
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </Button>
            ) : null}
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label="Choose files to upload"
            onKeyDown={handleDropZoneKeyDown}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={triggerFileSelect}
            className={cn(
              "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition-colors duration-200 sm:mt-6 sm:p-8",
              isDragging
                ? "border-primary bg-primary/10"
                : "border-muted-foreground/25 hover:border-primary/40 hover:bg-muted/30",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              onChange={handleFileSelect}
            />
            <UploadCloud className="mb-3 h-9 w-9 text-muted-foreground sm:h-10 sm:w-10" aria-hidden />
            <p className="font-semibold text-foreground">Choose a file or drag and drop here</p>
            <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">
              PDF or DOCX, up to 50 MB recommended
            </p>
            <Button type="button" variant="outline" size="sm" className="pointer-events-none mt-4">
              Browse files
            </Button>
          </div>
        </div>

        {files.length > 0 ? (
          <div className="border-t border-border p-5 sm:p-6">
            <ul className="space-y-4">
              <AnimatePresence mode="popLayout">
                {files.map((file) => (
                  <motion.li
                    key={file.id}
                    layout
                    variants={fileItemVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    transition={{ duration: 0.2 }}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-[10px] font-bold uppercase text-muted-foreground">
                        {(file.file.type.split("/")[1] ?? "").replace("+xml", "").slice(0, 3).toUpperCase() ||
                          "DOC"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {file.file.name}
                        </p>
                        <div className="text-xs text-muted-foreground">
                          {file.status === "uploading" ? (
                            <span>
                              {formatFileSize((file.file.size * file.progress) / 100)} of{" "}
                              {formatFileSize(file.file.size)}
                            </span>
                          ) : (
                            <span>{formatFileSize(file.file.size)}</span>
                          )}
                          <span className="mx-1 opacity-70">•</span>
                          <span
                            className={cn(
                              file.status === "uploading" && "text-primary",
                              file.status === "completed" && "text-emerald-600 dark:text-emerald-400",
                              file.status === "error" && "text-destructive",
                            )}
                          >
                            {file.status === "uploading"
                              ? "Uploading…"
                              : file.status === "completed"
                                ? "Complete"
                                : "Error"}
                          </span>
                        </div>
                        {file.status === "uploading" ? (
                          <Progress value={file.progress} className="mt-1.5 h-1.5" />
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {file.status === "completed" ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden />
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFileRemove(file.id);
                        }}
                      >
                        {file.status === "completed" ? (
                          <Trash2 className="h-4 w-4" />
                        ) : (
                          <X className="h-4 w-4" />
                        )}
                        <span className="sr-only">Remove file</span>
                      </Button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        ) : null}
        </motion.div>
      </div>
    );
  },
);

FileUploadCard.displayName = "FileUploadCard";
