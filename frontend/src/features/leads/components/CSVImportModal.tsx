'use client'

/**
 * CSVImportModal Component
 *
 * Modal for importing leads via CSV file with drag & drop and column mapping
 */

import { useState, useCallback, useRef } from 'react'
import { LeadCreate } from '@/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  X,
  Upload,
  FileSpreadsheet,
  Check,
  AlertTriangle,
  Loader2,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface CSVImportModalProps {
  isOpen: boolean
  onClose: () => void
  onImport: (leads: LeadCreate[]) => Promise<{ created: number; failed: number }>
}

interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

interface ColumnMapping {
  first_name?: string
  last_name?: string
  email?: string
  phone?: string
  company_name?: string
  job_title?: string
  linkedin_url?: string
}

const LEAD_FIELDS = [
  { key: 'first_name', label: 'First Name', required: false },
  { key: 'last_name', label: 'Last Name', required: false },
  { key: 'email', label: 'Email', required: false },
  { key: 'phone', label: 'Phone', required: false },
  { key: 'company_name', label: 'Company', required: false },
  { key: 'job_title', label: 'Job Title', required: false },
  { key: 'linkedin_url', label: 'LinkedIn URL', required: false },
]

export function CSVImportModal({ isOpen, onClose, onImport }: CSVImportModalProps) {
  const [step, setStep] = useState<'upload' | 'mapping' | 'importing' | 'complete'>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [parsedData, setParsedData] = useState<ParsedCSV | null>(null)
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({})
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ created: number; failed: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Parse CSV content
  const parseCSV = (content: string): ParsedCSV => {
    const lines = content.split('\n').filter(line => line.trim())
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''))
    const rows = lines.slice(1).map(line => {
      // Handle quoted values with commas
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

  // Auto-map columns based on header names
  const autoMapColumns = (headers: string[]): ColumnMapping => {
    const mapping: ColumnMapping = {}
    const headerLower = headers.map(h => h.toLowerCase())

    // First name
    const firstNameIdx = headerLower.findIndex(h =>
      h.includes('first') && h.includes('name') || h === 'firstname' || h === 'first_name'
    )
    if (firstNameIdx >= 0) mapping.first_name = headers[firstNameIdx]

    // Last name
    const lastNameIdx = headerLower.findIndex(h =>
      h.includes('last') && h.includes('name') || h === 'lastname' || h === 'last_name'
    )
    if (lastNameIdx >= 0) mapping.last_name = headers[lastNameIdx]

    // Email
    const emailIdx = headerLower.findIndex(h => h.includes('email'))
    if (emailIdx >= 0) mapping.email = headers[emailIdx]

    // Phone
    const phoneIdx = headerLower.findIndex(h =>
      h.includes('phone') || h.includes('tel') || h.includes('mobile')
    )
    if (phoneIdx >= 0) mapping.phone = headers[phoneIdx]

    // Company
    const companyIdx = headerLower.findIndex(h =>
      h.includes('company') || h.includes('organization') || h.includes('business')
    )
    if (companyIdx >= 0) mapping.company_name = headers[companyIdx]

    // Job Title
    const titleIdx = headerLower.findIndex(h =>
      h.includes('title') || h.includes('position') || h.includes('role')
    )
    if (titleIdx >= 0) mapping.job_title = headers[titleIdx]

    // LinkedIn
    const linkedinIdx = headerLower.findIndex(h => h.includes('linkedin'))
    if (linkedinIdx >= 0) mapping.linkedin_url = headers[linkedinIdx]

    return mapping
  }

  // Handle file selection
  const handleFile = useCallback(async (selectedFile: File) => {
    setError(null)
    setFile(selectedFile)

    try {
      const content = await selectedFile.text()
      const parsed = parseCSV(content)

      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        throw new Error('CSV file is empty or invalid')
      }

      setParsedData(parsed)
      setColumnMapping(autoMapColumns(parsed.headers))
      setStep('mapping')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV file')
      setFile(null)
    }
  }, [])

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

  // Handle import
  const handleImport = async () => {
    if (!parsedData) return

    setStep('importing')
    setImporting(true)

    // Convert parsed data to leads using mapping
    const leads: LeadCreate[] = parsedData.rows.map(row => {
      const lead: LeadCreate = {}
      const headerIndex = (header: string) => parsedData.headers.indexOf(header)

      if (columnMapping.first_name) {
        lead.first_name = row[headerIndex(columnMapping.first_name)] || undefined
      }
      if (columnMapping.last_name) {
        lead.last_name = row[headerIndex(columnMapping.last_name)] || undefined
      }
      if (columnMapping.email) {
        lead.email = row[headerIndex(columnMapping.email)] || undefined
      }
      if (columnMapping.phone) {
        lead.phone = row[headerIndex(columnMapping.phone)] || undefined
      }
      if (columnMapping.company_name) {
        lead.company_name = row[headerIndex(columnMapping.company_name)] || undefined
      }
      if (columnMapping.job_title) {
        lead.job_title = row[headerIndex(columnMapping.job_title)] || undefined
      }
      if (columnMapping.linkedin_url) {
        lead.linkedin_url = row[headerIndex(columnMapping.linkedin_url)] || undefined
      }

      return lead
    }).filter(lead => lead.email || lead.first_name || lead.company_name) // Filter empty leads

    try {
      const result = await onImport(leads)
      setImportResult(result)
      setStep('complete')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
      setStep('mapping')
    } finally {
      setImporting(false)
    }
  }

  // Reset and close
  const handleClose = () => {
    setStep('upload')
    setFile(null)
    setParsedData(null)
    setColumnMapping({})
    setImportResult(null)
    setError(null)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <Card className="w-full max-w-2xl mx-4 max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <CardHeader className="border-b border-border flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-primary rounded-xl flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5 text-white" />
              </div>
              <div>
                <CardTitle>Import Leads from CSV</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {step === 'upload' && 'Upload your CSV file'}
                  {step === 'mapping' && 'Map columns to lead fields'}
                  {step === 'importing' && 'Importing leads...'}
                  {step === 'complete' && 'Import complete!'}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={handleClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>

          {/* Progress Steps */}
          <div className="flex items-center gap-2 mt-4">
            {['upload', 'mapping', 'complete'].map((s, idx) => (
              <div key={s} className="flex items-center">
                <div
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold',
                    step === s || ['mapping', 'importing', 'complete'].indexOf(step) > ['upload', 'mapping', 'complete'].indexOf(s)
                      ? 'bg-primary text-white'
                      : 'bg-surface text-muted-foreground'
                  )}
                >
                  {idx + 1}
                </div>
                {idx < 2 && (
                  <div
                    className={cn(
                      'w-12 h-1 mx-2',
                      ['mapping', 'importing', 'complete'].indexOf(step) > idx
                        ? 'bg-primary'
                        : 'bg-surface'
                    )}
                  />
                )}
              </div>
            ))}
          </div>
        </CardHeader>

        {/* Content */}
        <CardContent className="flex-1 overflow-auto p-6">
          {/* Step 1: Upload */}
          {step === 'upload' && (
            <div
              className={cn(
                'border-2 border-dashed rounded-xl p-12 text-center transition-all',
                dragActive
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-primary/50 hover:bg-surface/50'
              )}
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

              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Upload className="w-8 h-8 text-primary" />
              </div>

              <h3 className="text-lg font-semibold text-foreground mb-2">
                Drag & drop your CSV file here
              </h3>
              <p className="text-muted-foreground mb-4">
                or click to browse
              </p>

              <Button
                variant="gradient"
                onClick={() => fileInputRef.current?.click()}
              >
                Select CSV File
              </Button>

              {error && (
                <div className="mt-4 p-3 bg-destructive/10 rounded-lg text-destructive text-sm">
                  {error}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Mapping */}
          {step === 'mapping' && parsedData && (
            <div className="space-y-6">
              {/* File Info */}
              <div className="flex items-center gap-3 p-3 bg-surface rounded-lg">
                <FileSpreadsheet className="w-6 h-6 text-primary" />
                <div className="flex-1">
                  <p className="font-medium text-foreground">{file?.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {parsedData.rows.length} rows, {parsedData.headers.length} columns
                  </p>
                </div>
                <Badge variant="success">{parsedData.rows.length} leads</Badge>
              </div>

              {/* Column Mapping */}
              <div className="space-y-4">
                <h4 className="font-semibold text-foreground">Map Your Columns</h4>
                <p className="text-sm text-muted-foreground">
                  Match your CSV columns to lead fields. We&apos;ve auto-detected some mappings.
                </p>

                <div className="grid grid-cols-2 gap-4">
                  {LEAD_FIELDS.map(field => (
                    <div key={field.key} className="space-y-2">
                      <label className="text-sm font-medium text-foreground">
                        {field.label}
                      </label>
                      <Select
                        value={columnMapping[field.key as keyof ColumnMapping] || '_none'}
                        onValueChange={value => {
                          setColumnMapping(prev => ({
                            ...prev,
                            [field.key]: value === '_none' ? undefined : value,
                          }))
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select column" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="_none">-- Not mapped --</SelectItem>
                          {parsedData.headers.map(header => (
                            <SelectItem key={header} value={header}>
                              {header}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview */}
              <div className="space-y-2">
                <h4 className="font-semibold text-foreground">Preview (First 3 Rows)</h4>
                <div className="border border-border rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-surface">
                        <tr>
                          {LEAD_FIELDS.filter(f => columnMapping[f.key as keyof ColumnMapping]).map(field => (
                            <th key={field.key} className="px-3 py-2 text-left font-medium text-foreground">
                              {field.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {parsedData.rows.slice(0, 3).map((row, rowIdx) => (
                          <tr key={rowIdx} className="border-t border-border">
                            {LEAD_FIELDS.filter(f => columnMapping[f.key as keyof ColumnMapping]).map(field => {
                              const colHeader = columnMapping[field.key as keyof ColumnMapping]
                              const colIdx = colHeader ? parsedData.headers.indexOf(colHeader) : -1
                              return (
                                <td key={field.key} className="px-3 py-2 text-muted-foreground">
                                  {colIdx >= 0 ? row[colIdx] || '-' : '-'}
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-destructive/10 rounded-lg text-destructive text-sm">
                  {error}
                </div>
              )}
            </div>
          )}

          {/* Step 3: Importing */}
          {step === 'importing' && (
            <div className="text-center py-12">
              <Loader2 className="w-16 h-16 text-primary animate-spin mx-auto mb-6" />
              <h3 className="text-xl font-semibold text-foreground mb-2">
                Importing Leads...
              </h3>
              <p className="text-muted-foreground">
                Please wait while we import your leads
              </p>
            </div>
          )}

          {/* Step 4: Complete */}
          {step === 'complete' && importResult && (
            <div className="text-center py-8">
              <div className="w-20 h-20 bg-success/10 rounded-full flex items-center justify-center mx-auto mb-6">
                <CheckCircle2 className="w-10 h-10 text-success" />
              </div>

              <h3 className="text-xl font-semibold text-foreground mb-2">
                Import Complete!
              </h3>

              <div className="flex items-center justify-center gap-6 my-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-success">{importResult.created}</div>
                  <div className="text-sm text-muted-foreground">Leads Created</div>
                </div>
                {importResult.failed > 0 && (
                  <div className="text-center">
                    <div className="text-3xl font-bold text-destructive">{importResult.failed}</div>
                    <div className="text-sm text-muted-foreground">Failed</div>
                  </div>
                )}
              </div>

              <Button variant="gradient" onClick={handleClose}>
                Done
              </Button>
            </div>
          )}
        </CardContent>

        {/* Footer */}
        {step === 'mapping' && (
          <div className="p-4 border-t border-border flex justify-between">
            <Button variant="outline" onClick={() => setStep('upload')}>
              Back
            </Button>
            <Button
              variant="gradient"
              onClick={handleImport}
              disabled={Object.values(columnMapping).filter(Boolean).length === 0}
              className="gap-2"
            >
              Import {parsedData?.rows.length || 0} Leads
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
