'use client'

/**
 * CSVImportModal Component
 *
 * Modal for importing leads via CSV file with drag & drop
 */

import { useState, useCallback, useRef } from 'react'
import { LeadCreate } from '@/types'
import {
  validateParsedLeadCsv,
  leadsFromParsedCsv,
} from '@/features/leads/csvLeadImportValidation'
import { Button } from '@/components/ui/button'
import {
  X,
  Upload,
  ArrowLeft,
} from 'lucide-react'

interface CSVImportModalProps {
  isOpen: boolean
  onClose: () => void
  onImport: (leads: LeadCreate[]) => Promise<{ created: number; failed: number }>
}

interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

export function CSVImportModal({ isOpen, onClose, onImport }: CSVImportModalProps) {
  const [file, setFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Parse CSV content
  const parseCSV = (content: string): ParsedCSV => {
    const lines = content.split('\n').filter(line => line.trim())
    const headers = lines[0]
      .split(',')
      .map(h => h.trim().replace(/^"|"$/g, '').replace(/^\ufeff/, ''))
    const rows = lines.slice(1).map(line => {
      const values: string[] = []
      let current = ''
      let inQuotes = false

      for (const char of line) {
        if (char === '"') {
          inQuotes = !inQuotes
        } else if (char === ',' && !inQuotes) {
          values.push(current.trim())
          current = ''
        } else {
          current += char
        }
      }
      values.push(current.trim())

      return values.map(v => v.replace(/^"|"$/g, ''))
    })

    return { headers, rows }
  }

  // Reset and close
  const handleClose = useCallback(() => {
    setFile(null)
    setError(null)
    onClose()
  }, [onClose])

  // Handle file selection
  const handleFile = useCallback(async (selectedFile: File) => {
    setError(null)
    setFile(selectedFile)

    try {
      const content = await selectedFile.text()
      const parsed = parseCSV(content)

      const validation = validateParsedLeadCsv(parsed)
      if (!validation.ok) {
        throw new Error(validation.error)
      }

      const leads: LeadCreate[] = leadsFromParsedCsv(parsed, validation.mapping)

      setImporting(true)
      await onImport(leads)
      setImporting(false)
      handleClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV file')
      setFile(null)
      setImporting(false)
    }
  }, [onImport, handleClose])

  // Handle drag events
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }, [])

  // Handle drop
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const files = e.dataTransfer.files
    if (files && files[0]) {
      if (files[0].type === 'text/csv' || files[0].name.endsWith('.csv')) {
        handleFile(files[0])
      } else {
        setError('Please upload a CSV file')
      }
    }
  }, [handleFile])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-3xl mx-4 bg-card rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-8 py-6 border-b border-border bg-primary/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClose}
                className="rounded-full w-10 h-10 text-primary"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <h2 className="text-2xl font-bold text-primary">
                IMPORT LEADS
              </h2>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              className="rounded-full w-10 h-10"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Tab */}
        <div className="px-8 pt-6">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white text-sm bg-gradient-primary">
            <Upload className="w-4 h-4" />
            CSV Upload
          </div>
        </div>

        {/* Content */}
        <div className="p-8">
          {error ? (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive font-medium"
            >
              {error}
            </div>
          ) : null}
          {/* Upload Section */}
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-foreground mb-4">
              UPLOAD CSV FILE
            </h3>
            
            <div
              className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
                dragActive
                  ? 'border-primary bg-primary/5'
                  : 'border-border-strong hover:border-primary/40 hover:bg-muted'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={e => {
                  if (e.target.files?.[0]) {
                    handleFile(e.target.files[0])
                  }
                }}
              />

              <Upload className="w-12 h-12 mx-auto mb-4 text-primary" />
              
              <p className="text-foreground font-medium mb-2">
                Drop your CSV file here or click to browse
              </p>
              <p className="text-sm text-muted-foreground mb-4">
                or click to browse
              </p>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="px-6 py-2 rounded-lg font-semibold text-white transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-primary"
              >
                {importing ? 'Importing...' : 'Select CSV File'}
              </button>
            </div>
          </div>

          {/* Required / optional columns */}
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-2">
              Required columns
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              <span className="font-medium text-foreground">Email</span> (valid address),{' '}
              <span className="font-medium text-foreground">name</span> (or first/last — not an email), and{' '}
              <span className="font-medium text-foreground">company</span> (not an email).{' '}
              <strong>Every</strong> row must pass; phone / role / LinkedIn are validated if those columns are
              filled.
            </p>
            <div className="grid grid-cols-3 gap-3 mb-4 max-w-xl mx-auto">
              {['Email', 'Name', 'Company'].map(column => (
                <div
                  key={column}
                  className="px-4 py-3 rounded-lg text-center text-sm font-semibold bg-primary/15 text-foreground border border-primary/20"
                >
                  {column}
                </div>
              ))}
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-2">Optional</h3>
            <div className="grid grid-cols-3 gap-3">
              {['Role', 'Phone', 'LinkedIn URL'].map(column => (
                <div
                  key={column}
                  className="px-4 py-3 rounded-lg text-center text-sm font-medium bg-muted text-muted-foreground"
                >
                  {column}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}