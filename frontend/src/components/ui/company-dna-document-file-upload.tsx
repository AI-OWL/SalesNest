'use client'

import type { FileUploadFileRejection } from '@ark-ui/react/file-upload'
import { FileUpload } from '@ark-ui/react/file-upload'
import { FileText, X } from 'lucide-react'

import { getFileIcon } from '@/components/ui/file-upload-demo'

const DNA_ACCEPT = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const

export type CompanyDnaDocumentFileUploadProps = {
  disabled?: boolean
  acceptedFiles: File[]
  onAcceptedFilesChange: (files: File[]) => void
  onRejections?: (rejections: FileUploadFileRejection[]) => void
  fileSteps?: string[]
  uploadHint?: string | null
}

export function rejectionSummary(rejections: FileUploadFileRejection[]): string {
  const first = rejections[0]
  if (!first) {
    return 'That file type is not supported. Upload PDF or Word documents (.pdf, .doc, .docx).'
  }
  const name = first.file.name
  const errors = first.errors.map((e) => String(e).toLowerCase())
  if (errors.some((e) => e.includes('type') || e.includes('accept') || e.includes('format'))) {
    return `"${name}" is not supported. Use PDF or Word (.pdf, .doc, .docx) only.`
  }
  if (errors.some((e) => e.includes('size') || e.includes('large'))) {
    return `"${name}" is too large. Each file must be 100MB or less.`
  }
  if (errors.some((e) => e.includes('many') || e.includes('max'))) {
    return 'You can upload up to 8 documents at a time.'
  }
  return `"${name}" could not be added. Use PDF or Word (.pdf, .doc, .docx).`
}

/** PDF / Word queue for Company Information — dropzone + list, matches modal tokens. */
export function CompanyDnaDocumentFileUpload({
  disabled,
  acceptedFiles,
  onAcceptedFilesChange,
  onRejections,
  fileSteps = [],
  uploadHint,
}: CompanyDnaDocumentFileUploadProps) {
  return (
    <div className="space-y-4">
      <FileUpload.Root
        disabled={disabled}
        maxFiles={8}
        maxFileSize={100 * 1024 * 1024}
        accept={[...DNA_ACCEPT]}
        acceptedFiles={acceptedFiles}
        onFileChange={(d) => {
          onAcceptedFilesChange(d.acceptedFiles)
        }}
        onFileReject={(d) => {
          onRejections?.(d.files)
        }}
        className="w-full space-y-4"
      >
        <FileUpload.Context>
          {({ acceptedFiles: list }) => (
            <>
              <FileUpload.Dropzone className="flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-10 transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] data-[dragging]:border-[color:var(--bb)] data-[dragging]:bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] sm:py-12">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)]">
                  <FileText className="h-5 w-5 text-[color:var(--blue)]" aria-hidden />
                </div>
                <div className="space-y-2 text-center">
                  <h3 className="text-sm font-semibold text-[color:var(--t1)]">Upload documents</h3>
                  <p className="text-sm text-[color:var(--t2)]">Drag & drop or click to browse</p>
                  <p className="text-xs text-[color:var(--t3)]">PDF & Word · Up to 8 files · 100MB each</p>
                </div>
              </FileUpload.Dropzone>

              {uploadHint ? (
                <p className="text-center text-sn-xs font-medium text-[color:var(--r)]">{uploadHint}</p>
              ) : null}

              {list.length > 0 ? (
                <div className="space-y-3">
                  <FileUpload.ItemGroup>
                    {list.map((file) => (
                      <FileUpload.Item
                        key={`${file.name}-${file.size}-${file.lastModified}`}
                        file={file}
                      >
                        <div className="flex items-center gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] p-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]">
                            {file.type.startsWith('image/') ? (
                              <FileUpload.ItemPreview type="image/*">
                                <FileUpload.ItemPreviewImage className="h-full w-full object-cover" />
                              </FileUpload.ItemPreview>
                            ) : (
                              getFileIcon(file)
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <FileUpload.ItemName className="truncate text-sm font-medium text-[color:var(--t1)]" />
                            <FileUpload.ItemSizeText className="text-xs text-[color:var(--t3)]" />
                          </div>
                          <FileUpload.ItemDeleteTrigger
                            type="button"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:pointer-events-none disabled:opacity-40"
                          >
                            <X className="h-4 w-4" aria-hidden />
                          </FileUpload.ItemDeleteTrigger>
                        </div>
                      </FileUpload.Item>
                    ))}
                  </FileUpload.ItemGroup>

                  <FileUpload.ClearTrigger
                    type="button"
                    className="inline-flex items-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-xs font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] focus:outline-none focus:ring-2 focus:ring-[color:var(--blue)] focus:ring-offset-2 focus:ring-offset-[color:var(--s2)] disabled:opacity-40"
                  >
                    Remove all
                  </FileUpload.ClearTrigger>
                </div>
              ) : null}
            </>
          )}
        </FileUpload.Context>

        <FileUpload.HiddenInput />
      </FileUpload.Root>

      {fileSteps.length > 0 ? (
        <ul className="space-y-1.5 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-4 py-3 text-left text-sn-xs text-[color:var(--blue)]">
          {fileSteps.map((s) => (
            <li key={s}>• {s}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
