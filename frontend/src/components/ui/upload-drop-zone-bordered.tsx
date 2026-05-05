'use client'

import { useId } from 'react'
import { Upload } from 'lucide-react'

import { cn } from '@/lib/utils'

export type UploadDropZoneBorderedProps = {
  className?: string
  /** Passed to the hidden file input. */
  accept?: string
  multiple?: boolean
  disabled?: boolean
  onFilesChange?: (files: FileList | null) => void
}

/**
 * Compact dashed-border upload target (label + hidden input).
 * Pair with your own drag/drop handlers if you need full DnD parity.
 */
export function UploadDropZoneBordered({
  className,
  accept,
  multiple,
  disabled,
  onFilesChange,
}: UploadDropZoneBorderedProps) {
  const reactId = useId()
  const inputId = `${reactId}-upload`

  return (
    <div
      className={cn(
        'flex h-40 max-w-md items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/30',
        className,
      )}
    >
      <label
        htmlFor={inputId}
        className={cn(
          'cursor-pointer p-4 text-center md:p-8',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        <Upload className="mx-auto size-10 text-primary" aria-hidden strokeWidth={1.5} />
        <p className="mx-auto mt-3 max-w-xs text-sm text-foreground">
          Click to <span className="font-medium text-primary">upload your file</span> or drag and drop your file here
        </p>
      </label>
      <input
        id={inputId}
        type="file"
        className="sr-only"
        aria-label="Upload file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          onFilesChange?.(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

export default UploadDropZoneBordered
