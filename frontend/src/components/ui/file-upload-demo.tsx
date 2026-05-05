'use client'

import { FileUpload } from '@ark-ui/react/file-upload'
import {
  FileText,
  X,
  File as FileIcon,
  FileArchive,
  FileSpreadsheet,
  Video,
  Headphones,
  Image as ImageIcon,
} from 'lucide-react'

export function getFileIcon(file: File) {
  const fileType = file.type
  const fileName = file.name

  if (
    fileType.includes('pdf') ||
    fileName.endsWith('.pdf') ||
    fileType.includes('word') ||
    fileName.endsWith('.doc') ||
    fileName.endsWith('.docx')
  ) {
    return <FileText className="h-4 w-4 opacity-60" aria-hidden />
  }
  if (
    fileType.includes('zip') ||
    fileType.includes('archive') ||
    fileName.endsWith('.zip') ||
    fileName.endsWith('.rar')
  ) {
    return <FileArchive className="h-4 w-4 opacity-60" aria-hidden />
  }
  if (fileType.includes('excel') || fileName.endsWith('.xls') || fileName.endsWith('.xlsx')) {
    return <FileSpreadsheet className="h-4 w-4 opacity-60" aria-hidden />
  }
  if (fileType.includes('video/')) {
    return <Video className="h-4 w-4 opacity-60" aria-hidden />
  }
  if (fileType.includes('audio/')) {
    return <Headphones className="h-4 w-4 opacity-60" aria-hidden />
  }
  if (fileType.startsWith('image/')) {
    return <ImageIcon className="h-4 w-4 opacity-60" aria-hidden />
  }
  return <FileIcon className="h-4 w-4 opacity-60" aria-hidden />
}

/** Multi-file dropzone + list (no default files). Uses design tokens. */
export default function FileUploadMultiDemo() {
  return (
    <FileUpload.Root maxFiles={10} maxFileSize={100 * 1024 * 1024} className="w-full max-w-2xl space-y-4">
      <FileUpload.Context>
        {({ acceptedFiles }) => (
          <>
            <FileUpload.Dropzone className="flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-12 transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] data-[dragging]:border-[color:var(--bb)] data-[dragging]:bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))]">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)]">
                <FileText className="h-5 w-5 text-[color:var(--t3)]" aria-hidden />
              </div>

              <div className="space-y-2 text-center">
                <h3 className="text-sm font-medium text-[color:var(--t1)]">Upload files</h3>
                <p className="text-sm text-[color:var(--t2)]">Drag & drop or click to browse</p>
                <p className="text-xs text-[color:var(--t3)]">All files · Max 10 files · Up to 100MB</p>
              </div>
            </FileUpload.Dropzone>

            {acceptedFiles.length > 0 ? (
              <div className="space-y-3">
                <FileUpload.ItemGroup>
                  {acceptedFiles.map((file) => (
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

                        <FileUpload.ItemDeleteTrigger className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]">
                          <X className="h-4 w-4" aria-hidden />
                        </FileUpload.ItemDeleteTrigger>
                      </div>
                    </FileUpload.Item>
                  ))}
                </FileUpload.ItemGroup>

                <FileUpload.ClearTrigger className="inline-flex items-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-xs font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] focus:outline-none focus:ring-2 focus:ring-[color:var(--blue)] focus:ring-offset-2 focus:ring-offset-[color:var(--s2)]">
                  Remove all files
                </FileUpload.ClearTrigger>
              </div>
            ) : null}
          </>
        )}
      </FileUpload.Context>

      <FileUpload.HiddenInput />
    </FileUpload.Root>
  )
}
