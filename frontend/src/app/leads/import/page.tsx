'use client'

import { useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  ArrowLeft,
  Upload,
  Plug,
  FileText,
  ChevronRight,
} from 'lucide-react'

interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

export default function ImportLeadsPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'csv' | 'crm'>('csv')
  const [file, setFile] = useState<File | null>(null)
  const [parsedData, setParsedData] = useState<ParsedCSV | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const parseCSV = (content: string): ParsedCSV => {
    const lines = content.split('\n').filter(line => line.trim())
    
    if (lines.length === 0) {
      return { headers: [], rows: [] }
    }
    
    const firstLine = lines[0]
    const headers = firstLine.split(',').map(h => h.trim().replace(/^"|"$/g, ''))
    
    const rows: string[][] = []
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]
      if (!line.trim()) continue
      
      const values: string[] = []
      let current = ''
      let inQuotes = false

      for (let j = 0; j < line.length; j++) {
        const char = line[j]
        
        if (char === '"') {
          inQuotes = !inQuotes
        } else if (char === ',' && !inQuotes) {
          values.push(current.trim().replace(/^"|"$/g, ''))
          current = ''
        } else {
          current += char
        }
      }
      
      values.push(current.trim().replace(/^"|"$/g, ''))
      
      if (values.length > 0) {
        rows.push(values)
      }
    }

    return { headers, rows }
  }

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV file')
      setFile(null)
      setParsedData(null)
    }
  }, [])

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }, [])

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

  const handleNext = () => {
    if (parsedData && file) {
      sessionStorage.setItem('csvData', JSON.stringify(parsedData))
      sessionStorage.setItem('csvFileName', file.name)
      router.push('/leads/import/select')
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full flex flex-col overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)'
          }}>
          
          {/* Header */}
          <div className="px-8 py-6 flex-shrink-0">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/leads')}
                className="rounded-full w-12 h-12"
                style={{ 
                  background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)',
                  color: 'white'
                }}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <h1 className="text-3xl font-bold" style={{ color: '#9358ED' }}>
                IMPORT LEADS
              </h1>
            </div>
          </div>

          {/* Tabs */}
          <div className="px-8 flex-shrink-0">
            <div className="flex gap-1">
              <button
                onClick={() => setActiveTab('csv')}
                className={`flex items-center gap-2 px-6 py-3 font-bold text-sm transition-all ${
                  activeTab === 'csv'
                    ? 'text-white'
                    : 'text-gray-400 bg-transparent'
                }`}
                style={{
                  background: activeTab === 'csv' 
                    ? 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)'
                    : 'transparent',
                  borderTopLeftRadius: '12px',
                  borderTopRightRadius: '12px'
                }}
              >
                <Upload className="w-4 h-4" />
                CSV Upload
              </button>
              
              <button
                onClick={() => setActiveTab('crm')}
                className={`flex items-center gap-2 px-6 py-3 font-bold text-sm transition-all ${
                  activeTab === 'crm'
                    ? 'text-white'
                    : 'text-gray-400 bg-transparent'
                }`}
                style={{
                  background: activeTab === 'crm' 
                    ? 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)'
                    : 'transparent',
                  borderTopLeftRadius: '12px',
                  borderTopRightRadius: '12px'
                }}
              >
                <Plug className="w-4 h-4" />
                CRM Sync
              </button>
            </div>
          </div>

          {/* Content Card */}
          <div className="flex-1 px-8 pb-8 min-h-0">
            <div 
              className="bg-white h-full rounded-2xl p-8 shadow-sm border-2 flex flex-col overflow-auto"
              style={{ 
                borderColor: '#9358ED',
                borderTopLeftRadius: '0px'
              }}
            >
              
              {activeTab === 'csv' && (
                <div className="flex flex-col h-full">
                  {/* Upload Section */}
                  <div className="flex-shrink-0">
                    <h3 className="text-sm font-bold text-gray-900 mb-4">
                      UPLOAD CSV FILE
                    </h3>
                    
                    <div
                      className={`border-2 border-dashed rounded-xl ${parsedData ? 'py-10' : 'py-16'} px-12 text-center transition-all ${
                        dragActive ? 'bg-purple-50' : 'bg-white'
                      }`}
                      style={{
                        borderColor: dragActive ? '#9358ED' : '#d1d5db'
                      }}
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

                      <p className="text-gray-900 font-semibold mb-1 text-base">
                        Drop your CSV file here or click to browse
                      </p>
                      <p className="text-sm text-gray-400 mb-6">
                        or click to browse
                      </p>

                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="px-8 py-3 rounded-lg font-bold text-white transition-all shadow-md text-sm"
                        style={{
                          background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)'
                        }}
                      >
                        {parsedData ? 'Change CSV File' : 'Select CSV file'}
                      </button>

                      {error && (
                        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                          {error}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* File Info Card - Show after upload */}
                  {parsedData && (
                    <div className="mt-6 p-4 rounded-xl border-2 bg-blue-50 flex items-center justify-between flex-shrink-0"
                      style={{ borderColor: '#BFDBFE' }}>
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center border"
                          style={{ borderColor: '#BFDBFE' }}>
                          <FileText className="w-6 h-6" style={{ color: '#9358ED' }} />
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 text-sm">File Name</h3>
                          <p className="text-xs text-gray-500">
                            {parsedData.rows.length} rows, {parsedData.headers.length} columns
                          </p>
                        </div>
                      </div>
                      <div className="bg-white px-4 py-2 rounded-lg shadow-sm border"
                        style={{ borderColor: '#BFDBFE' }}>
                        <span className="font-bold text-sm text-gray-900">{parsedData.rows.length} Leads</span>
                      </div>
                    </div>
                  )}

                  {/* Preview Section - Show after upload */}
                  {parsedData && (
                    <div className="mt-6 flex-shrink-0">
                      <h3 className="text-sm font-bold text-gray-900 mb-3">
                        PREVIEW:
                      </h3>
                      
                      <div className="grid grid-cols-3 gap-4">
                        {parsedData.rows[0] && parsedData.rows[0].slice(0, 6).map((cell, i) => (
                          <div 
                            key={i} 
                            className="py-3 px-4 rounded-lg text-center truncate text-sm font-medium text-gray-800"
                            style={{
                              background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)'
                            }}
                          >
                            {cell || '-'}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Required Columns - Only show BEFORE file upload */}
                  {!parsedData && (
                    <div className="mt-8 flex-shrink-0">
                      <h3 className="text-sm font-bold text-gray-900 mb-4">
                        REQUIRED CSV COLUMNS:
                      </h3>
                      
                      <div className="grid grid-cols-3 gap-4">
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
                            className="px-4 py-4 rounded-lg text-center text-sm font-semibold"
                            style={{
                              background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)',
                              color: '#4b5563'
                            }}
                          >
                            {column}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Next Button - Only show when file is selected */}
                  {parsedData && (
                    <div className="flex justify-center mt-8 flex-shrink-0">
                      <button
                        onClick={handleNext}
                        className="px-20 py-3 rounded-full font-bold text-lg flex items-center gap-3 transition-all shadow-lg hover:shadow-xl"
                        style={{
                          background: 'white',
                          border: '3px solid #9358ED',
                          color: '#1f2937'
                        }}
                      >
                        NEXT
                        <ChevronRight className="w-6 h-6" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'crm' && (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center opacity-50">
                    <Plug className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                    <h3 className="text-xl font-bold text-gray-400 mb-2">
                      CRM Sync Coming Soon
                    </h3>
                    <p className="text-gray-400">
                      Connect your CRM to automatically sync leads
                    </p>
                  </div>
                </div>
              )}
              
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}