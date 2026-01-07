'use client'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { X, Upload } from 'lucide-react'

interface ImportCsvModalUIProps {
  isOpen: boolean
  onClose: () => void
  onNext?: () => void
}

export function ImportCsvModalUI({
  isOpen,
  onClose,
  onNext,
}: ImportCsvModalUIProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <Card className="w-full max-w-xl rounded-2xl p-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-foreground">
              Import Leads from CSV
            </h2>
            <p className="text-sm text-muted-foreground">
              Upload your CSV file
            </p>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-muted-foreground"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Drop zone */}
        <div className="mt-6 rounded-xl border-2 border-dashed border-primary/40 bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Upload className="h-6 w-6 text-primary" />
          </div>

          <h3 className="text-sm font-medium text-foreground">
            Drag and drop file here
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            or click to browse
          </p>

          <Button
            className="mt-4 bg-primary text-white hover:bg-primary-hover"
          >
            Select CSV file
          </Button>
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            className="min-w-[100px]"
          >
            Cancel
          </Button>

          <Button
            className="min-w-[100px] bg-primary text-white hover:bg-primary-hover"
            onClick={onNext}
          >
            Next
          </Button>
        </div>
      </Card>
    </div>
  )
}
