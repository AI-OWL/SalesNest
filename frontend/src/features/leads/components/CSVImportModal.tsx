'use client'

/**
 * CSVImportModal Component
 *
 * Modal for importing leads via CSV file with drag & drop
 */

import { useState, useCallback, useRef } from 'react'
import { LeadCreate } from '@/types'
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

interface ColumnMapping {
  first_name?: string
  last_name?: string
  email?: string
  phone?: string
  company_name?: string
  job_title?: string
  linkedin_url?: string
}

export function CSVImportModal({ isOpen, onClose, onImport }: CSVImportModalProps) {
  const [step, setStep] = useState<'upload' | 'mapping' | 'importing' | 'complete'>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [parsedData, setParsedData] = useState<ParsedCSV | null>(null)
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({})
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Parse CSV content
  const parseCSV = (content: string): ParsedCSV => {
    const lines = content.split('\n').filter(line => line.trim())
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''))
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

  // Auto-map columns based on header names
  const autoMapColumns = (headers: string[]): ColumnMapping => {
    const mapping: ColumnMapping = {}
    const headerLower = headers.map(h => h.toLowerCase())

    const firstNameIdx = headerLower.findIndex(h =>
      h.includes('first') && h.includes('name') || h === 'firstname' || h === 'first_name'
    )
    if (firstNameIdx >= 0) mapping.first_name = headers[firstNameIdx]

    const lastNameIdx = headerLower.findIndex(h =>
      h.includes('last') && h.includes('name') || h === 'lastname' || h === 'last_name'
    )
    if (lastNameIdx >= 0) mapping.last_name = headers[lastNameIdx]

    const emailIdx = headerLower.findIndex(h => h.includes('email'))
    if (emailIdx >= 0) mapping.email = headers[emailIdx]

    const phoneIdx = headerLower.findIndex(h =>
      h.includes('phone') || h.includes('tel') || h.includes('mobile')
    )
    if (phoneIdx >= 0) mapping.phone = headers[phoneIdx]

    const companyIdx = headerLower.findIndex(h =>
      h.includes('company') || h.includes('organization') || h.includes('business')
    )
    if (companyIdx >= 0) mapping.company_name = headers[companyIdx]

    const titleIdx = headerLower.findIndex(h =>
      h.includes('title') || h.includes('position') || h.includes('role')
    )
    if (titleIdx >= 0) mapping.job_title = headers[titleIdx]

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
      
      // Auto import after parsing
      const leads: LeadCreate[] = parsed.rows.map(row => {
        const lead: LeadCreate = {}
        const mapping = autoMapColumns(parsed.headers)
        const headerIndex = (header: string) => parsed.headers.indexOf(header)

        if (mapping.first_name) {
          lead.first_name = row[headerIndex(mapping.first_name)] || undefined
        }
        if (mapping.last_name) {
          lead.last_name = row[headerIndex(mapping.last_name)] || undefined
        }
        if (mapping.email) {
          lead.email = row[headerIndex(mapping.email)] || undefined
        }
        if (mapping.phone) {
          lead.phone = row[headerIndex(mapping.phone)] || undefined
        }
        if (mapping.company_name) {
          lead.company_name = row[headerIndex(mapping.company_name)] || undefined
        }
        if (mapping.job_title) {
          lead.job_title = row[headerIndex(mapping.job_title)] || undefined
        }
        if (mapping.linkedin_url) {
          lead.linkedin_url = row[headerIndex(mapping.linkedin_url)] || undefined
        }

        return lead
      }).filter(lead => lead.email || lead.first_name || lead.company_name)

      setImporting(true)
      await onImport(leads)
      setImporting(false)
      handleClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV file')
      setFile(null)
      setImporting(false)
    }
  }, [onImport])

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

  // Reset and close
  const handleClose = () => {
    setStep('upload')
    setFile(null)
    setParsedData(null)
    setColumnMapping({})
    setError(null)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-3xl mx-4 bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-8 py-6 border-b border-gray-200"
          style={{
            background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)'
          }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClose}
                className="rounded-full w-10 h-10"
                style={{ color: '#9358ED' }}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <h2 className="text-2xl font-bold" style={{ color: '#9358ED' }}>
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
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white text-sm"
            style={{
              background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)'
            }}>
            <Upload className="w-4 h-4" />
            CSV Upload
          </div>
        </div>

        {/* Content */}
        <div className="p-8">
          {/* Upload Section */}
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">
              UPLOAD CSV FILE
            </h3>
            
            <div
              className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
                dragActive
                  ? 'border-purple-500 bg-purple-50'
                  : 'border-gray-300 hover:border-purple-400 hover:bg-gray-50'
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

              <Upload className="w-12 h-12 mx-auto mb-4" style={{ color: '#9358ED' }} />
              
              <p className="text-gray-700 font-medium mb-2">
                Drop your CSV file here or click to browse
              </p>
              <p className="text-sm text-gray-500 mb-4">
                or click to browse
              </p>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="px-6 py-2 rounded-lg font-semibold text-white transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)'
                }}
              >
                {importing ? 'Importing...' : 'Select CSV File'}
              </button>

              {error && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Required Columns Section */}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-4">
              REQUIRED CSV COLUMNS:
            </h3>
            
            <div className="grid grid-cols-3 gap-3">
              {[
                'Name',
                'Company',
                'Role',
                'Email',
                'Phone',
                'LinkedIn URL'
              ].map((column) => (
                <div
                  key={column}
                  className="px-4 py-3 rounded-lg text-center text-sm font-medium"
                  style={{
                    background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)',
                    color: '#6b7280'
                  }}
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