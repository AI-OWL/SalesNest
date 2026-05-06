'use client'

import { FileUpload } from '@ark-ui/react/file-upload'
import { User } from 'lucide-react'

/** Single-image picker — Ark UI + app tokens (shadcn-style layout). */
export default function FileUploadImageBasic() {
  return (
    <FileUpload.Root maxFiles={1} accept="image/*" className="flex flex-col items-start gap-3">
      <FileUpload.Context>
        {({ acceptedFiles }) => (
          <>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
                {acceptedFiles.length > 0 ? (
                  <FileUpload.ItemGroup>
                    <FileUpload.Item file={acceptedFiles[0]}>
                      <FileUpload.ItemPreview type="image/*">
                        <FileUpload.ItemPreviewImage className="h-full w-full object-cover" />
                      </FileUpload.ItemPreview>
                    </FileUpload.Item>
                  </FileUpload.ItemGroup>
                ) : (
                  <User className="h-5 w-5 text-[color:var(--t3)]" aria-hidden />
                )}
              </div>

              <FileUpload.Trigger className="rounded-lg bg-[color:var(--t1)] px-4 py-2 text-sm font-medium text-[color:var(--s1)] transition-colors hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-[color:var(--blue)] focus:ring-offset-2 focus:ring-offset-[color:var(--s2)] dark:bg-[color:var(--s3)] dark:text-[color:var(--t1)] dark:hover:bg-[color:var(--s4)]">
                {acceptedFiles.length > 0 ? 'Change image' : 'Upload image'}
              </FileUpload.Trigger>
            </div>

            {acceptedFiles.length > 0 ? (
              <FileUpload.ItemGroup>
                <FileUpload.Item file={acceptedFiles[0]} className="flex items-center gap-2">
                  <FileUpload.ItemName className="text-sm text-[color:var(--t2)]" />
                  <FileUpload.ItemDeleteTrigger className="text-sm text-[color:var(--r)] hover:opacity-90">
                    Remove
                  </FileUpload.ItemDeleteTrigger>
                </FileUpload.Item>
              </FileUpload.ItemGroup>
            ) : null}
          </>
        )}
      </FileUpload.Context>

      <FileUpload.HiddenInput />
    </FileUpload.Root>
  )
}
