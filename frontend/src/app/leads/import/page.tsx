'use client'

import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import {
  ArrowLeft,
  Upload,
  Plug,
  FileText,
  ChevronRight,
  CheckCircle2,
  RefreshCw,
  Loader2
} from 'lucide-react'
import { validateParsedLeadCsv, getCsvUploadSummary } from '@/features/leads/csvLeadImportValidation'

interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

export default function ImportLeadsPage() {
  const router = useRouter()
  const pathname = usePathname()
  const { getToken } = useAuthStore()
  const { 
    connections, 
    providers, 
    loading, 
    fetchConnections, 
    fetchProviders, 
    startSync,
    syncing: manualSyncingId 
  } = useCRMStore()

  const [activeTab, setActiveTab] = useState<'csv' | 'crm'>('csv')
  const [file, setFile] = useState<File | null>(null)
  const [parsedData, setParsedData] = useState<ParsedCSV | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [csvRowStats, setCsvRowStats] = useState<{ valid: number; total: number } | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  //  Track which provider completed sync for redirect
  const [completedSyncProvider, setCompletedSyncProvider] = useState<string | null>(null)

  useEffect(() => {
    if (pathname !== '/leads/import') return
    const flash = sessionStorage.getItem('csvImportFlashError')
    if (!flash) return
    setError(flash)
    sessionStorage.removeItem('csvImportFlashError')
  }, [pathname])

  // Initialize CRM data for the Sync tab
  useEffect(() => {
    const init = async () => {
      const token = await getToken()
      if (token) {
        await Promise.all([fetchProviders(token), fetchConnections(token)])
      }
    }
    init()
  }, [getToken, fetchProviders, fetchConnections])

  //  VERIFY SYNC STATUS - Reset stale syncs from interrupted sessions
  useEffect(() => {
    const verifySyncStatus = async () => {
      const token = await getToken()
      if (!token) return

      // If manualSyncingId exists, verify it's actually syncing
      if (manualSyncingId) {
        const connection = connections.find(c => c.provider === manualSyncingId)
        
        // If connection status is not 'syncing', clear the syncing state
        if (connection && connection.status !== 'syncing') {
          console.log('⚠️ Clearing stale sync state for:', manualSyncingId)
          useCRMStore.setState({ syncing: null })
        }
      }
    }

    // Only run after connections are loaded
    if (connections.length > 0) {
      verifySyncStatus()
    }
  }, [manualSyncingId, connections, getToken])

  //  REDIRECT AFTER SYNC COMPLETES
  useEffect(() => {
    if (completedSyncProvider && !manualSyncingId && !loading && activeTab === 'crm') {
      console.log(`Sync complete for ${completedSyncProvider}. Redirecting...`)
      setTimeout(() => {
        router.push('/leads')
      }, 500)
    }
  }, [manualSyncingId, loading, completedSyncProvider, router, activeTab])

  // TRACK WHEN SYNC STARTS
  useEffect(() => {
    if (manualSyncingId) {
      console.log(`⏳ Sync started for: ${manualSyncingId}`)
      setCompletedSyncProvider(manualSyncingId)
    }
  }, [manualSyncingId])

  // Map providers to connection status for the Sync Grid
  const crmStatusList = useMemo(() => {
    return providers.map(provider => {
      const connection = connections.find(c => c.provider === provider.id)
      const isConnected = connection?.status === 'connected'
      const isSyncing = connection?.status === 'syncing' || manualSyncingId === provider.id
      
      return {
        ...provider,
        connection,
        isConnected,
        isSyncing,
        leadCount: connection?.last_sync_leads_count || 0
      }
    })
  }, [providers, connections, manualSyncingId])

  const uploadSummary = useMemo(() => {
    if (!parsedData || !csvRowStats) return null
    return getCsvUploadSummary(
      parsedData.headers,
      csvRowStats.valid,
      csvRowStats.total
    )
  }, [parsedData, csvRowStats])

  const parseCSV = (content: string): ParsedCSV => {
    const lines = content.split('\n').filter(line => line.trim())
    if (lines.length === 0) return { headers: [], rows: [] }
    const headers = lines[0]
      .split(',')
      .map(h => h.trim().replace(/^"|"$/g, '').replace(/^\ufeff/, ''))
    const rows = lines.slice(1).map(line => {
      return line.split(',').map(v => v.trim().replace(/^"|"$/g, ''))
    })
    return { headers, rows }
  }

  const handleFile = useCallback(async (selectedFile: File) => {
    setError(null)
    setCsvRowStats(null)
    setFile(selectedFile)
    try {
      const content = await selectedFile.text()
      const parsed = parseCSV(content)
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        throw new Error('CSV is empty')
      }
      const validation = validateParsedLeadCsv(parsed)
      if (!validation.ok) {
        setError(validation.error)
        setFile(null)
        setParsedData(null)
        return
      }
      setParsedData(parsed)
      setCsvRowStats({ valid: validation.validRowCount, total: validation.totalRows })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse CSV'
      setError(msg)
      setFile(null)
      setParsedData(null)
    }
  }, [])

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation()
    setDragActive(e.type === 'dragenter' || e.type === 'dragover')
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragActive(false)
    const files = e.dataTransfer.files
    if (files?.[0]?.name.endsWith('.csv')) handleFile(files[0])
    else setError('Please upload a CSV file')
  }

  const handleNext = () => {
    if (!parsedData || !file) return
    const validation = validateParsedLeadCsv(parsedData)
    if (!validation.ok) {
      setError(validation.error)
      setParsedData(null)
      setFile(null)
      setCsvRowStats(null)
      return
    }
    sessionStorage.setItem('csvData', JSON.stringify(parsedData))
    sessionStorage.setItem('csvFileName', file.name)
    router.push('/leads/import/select')
  }

  // FIXED: Only sync when explicitly clicked
  const handleCRMSync = async (providerId: string) => {
    console.log(`🖱️ User clicked Sync for: ${providerId}`)
    
    // Prevent double-clicks while syncing
    if (manualSyncingId) {
      console.log('⚠️ Sync already in progress, ignoring click')
      return
    }
    
    const token = await getToken()
    if (token) {
      console.log('📡 Starting sync...')
      await startSync(providerId as any, token)
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full flex flex-col overflow-hidden bg-muted">

          <div className="px-8 pt-6 pb-4 flex-shrink-0">
            <button
              onClick={() => router.push('/leads')}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Lead Library
            </button>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Import Leads</h1>
          </div>

          <div className="px-8 flex-shrink-0">
            <div className="flex gap-1">
              <button
                onClick={() => setActiveTab('csv')}
                className={`flex items-center gap-2 px-5 py-2.5 font-bold text-sm transition-all rounded-t-xl ${activeTab === 'csv' ? 'bg-card text-foreground border border-b-0 border-border' : 'text-muted-foreground hover:text-foreground bg-transparent'}`}
              >
                <Upload className="w-4 h-4" /> CSV Upload
              </button>

              <button
                onClick={() => setActiveTab('crm')}
                className={`flex items-center gap-2 px-5 py-2.5 font-bold text-sm transition-all rounded-t-xl ${activeTab === 'crm' ? 'bg-card text-foreground border border-b-0 border-border' : 'text-muted-foreground hover:text-foreground bg-transparent'}`}
              >
                <Plug className="w-4 h-4" /> CRM Sync
              </button>
            </div>
          </div>

          <div className="flex-1 px-8 pb-8 min-h-0">
            <div className="bg-card h-full rounded-2xl p-8 shadow-sm border border-border flex flex-col overflow-auto"
              style={{ borderTopLeftRadius: '0px' }}>
              
              {activeTab === 'csv' ? (
                <div className="flex flex-col h-full">
                  <div className="flex-shrink-0">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-4">Upload CSV file</h3>
                    <div
                      className={`border-2 border-dashed rounded-xl ${parsedData ? 'py-10' : 'py-16'} px-12 text-center transition-all ${dragActive ? 'bg-primary/5 border-primary' : 'bg-muted/50 border-border'}`}
                      onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}
                    >
                      <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
                      <p className="text-foreground font-semibold mb-1 text-base">Drop your CSV file here or click to browse</p>
                      <p className="text-sm text-muted-foreground mb-6">or click to browse</p>
                      <button onClick={() => fileInputRef.current?.click()} className="px-8 py-3 rounded-xl font-bold text-primary-foreground transition-all shadow-btn-3d text-sm bg-primary hover:bg-primary-hover">
                        {parsedData ? 'Change CSV File' : 'Select CSV file'}
                      </button>
                    </div>
                    {error ? (
                      <div
                        role="alert"
                        className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive font-medium"
                      >
                        {error}
                      </div>
                    ) : null}
                  </div>

                  {parsedData && (
                    <div className="mt-6 p-4 rounded-xl border border-border bg-muted/50 flex items-center justify-between flex-shrink-0">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-card rounded-lg flex items-center justify-center border border-border">
                          <FileText className="w-6 h-6 text-primary" />
                        </div>
                        <div>
                          <h3 className="font-bold text-foreground text-sm">{file?.name || 'File'}</h3>
                          <p className="text-xs text-muted-foreground">
                            {parsedData.rows.length} rows, {parsedData.headers.length} columns
                            {csvRowStats && csvRowStats.valid < csvRowStats.total && (
                              <span className="block mt-1 text-amber-700 dark:text-amber-400">
                                {csvRowStats.valid} rows ready to import ({csvRowStats.total - csvRowStats.valid} rows
                                missing required fields will be skipped)
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="bg-card px-4 py-2 rounded-lg shadow-sm border border-border">
                        <span className="font-bold text-sm text-foreground">{parsedData.rows.length} Leads</span>
                      </div>
                    </div>
                  )}

                  {parsedData && uploadSummary ? (
                    <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm flex-shrink-0">
                      <p className="font-semibold text-foreground mb-2">What we found in your file</p>
                      <p className="text-muted-foreground mb-2">
                        <span className="font-medium text-foreground">Columns we mapped: </span>
                        {uploadSummary.detectedLabels.join(' · ')}
                      </p>
                      <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
                        {uploadSummary.messages.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                      <p className="mt-3 text-xs text-muted-foreground border-t border-border/60 pt-3">
                        When you&apos;re happy with this file, click <span className="font-semibold text-foreground">Continue</span>{' '}
                        to pick which rows to import.
                      </p>
                    </div>
                  ) : null}

                  {parsedData ? (
                    <div className="mt-8 flex justify-center">
                      <button onClick={handleNext} className="px-12 py-3 rounded-xl font-bold text-sm flex items-center gap-2 transition-all shadow-btn-3d bg-primary text-primary-foreground hover:bg-primary-hover">
                        Continue <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-8 flex-shrink-0 space-y-4">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground mb-2">Required columns</h3>
                        <p className="text-xs text-muted-foreground mb-3">
                          Your CSV must include <strong>email</strong>, <strong>name</strong>, and{' '}
                          <strong>company</strong>. Every data row needs all three filled in.
                        </p>
                        <div className="grid grid-cols-3 gap-3 max-w-xl">
                          {['Email', 'Name', 'Company'].map(column => (
                            <div
                              key={column}
                              className="px-4 py-3 rounded-lg text-center text-sm font-semibold bg-primary/10 text-foreground border border-primary/20"
                            >
                              {column}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-muted-foreground mb-3">Optional</h3>
                        <div className="grid grid-cols-3 gap-3">
                          {['Role', 'Phone', 'LinkedIn URL'].map(column => (
                            <div
                              key={column}
                              className="px-4 py-3 rounded-lg text-center text-sm font-medium bg-muted text-muted-foreground border border-border"
                            >
                              {column}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* FIXED CRM SYNC SECTION */
                <div className="flex flex-col h-full animate-in fade-in duration-300">
                  <div className="flex-shrink-0 mb-8">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-2">Sync from CRM</h3>
                    <p className="text-sm text-muted-foreground">
                      {manualSyncingId 
                        ? 'Syncing leads from your CRM. Please wait...'
                        : 'Click "Sync Now" button to import leads from your connected CRM.'
                      }
                    </p>
                  </div>

                  {loading ? (
                    <div className="flex-1 flex items-center justify-center"><Loader2 className="w-10 h-10 text-primary animate-spin" /></div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 overflow-auto pr-2">
                      {crmStatusList.map((item) => (
                        <CRMImportCard 
                          key={item.id}
                          name={item.name}
                          leadsCount={item.leadCount}
                          isConnected={item.isConnected}
                          isSyncing={item.isSyncing}
                          onSync={() => handleCRMSync(item.id)}
                          onConnect={() => router.push('/settings/integrations')}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}

// FIXED CRMImportCard Component
function CRMImportCard({ name, leadsCount, isConnected, isSyncing, onSync, onConnect }: any) {
  return (
    <div
      className={`p-6 rounded-2xl border transition-all ${
        isSyncing
          ? 'bg-primary/5 border-primary/20'
          : isConnected
            ? 'bg-success/5 border-success/20 shadow-sm'
            : 'bg-muted/50 border-border opacity-60'
      }`}
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h4 className="font-bold text-foreground">{name}</h4>
          <p className={`text-xs font-semibold mt-1 ${
            isSyncing
              ? 'text-primary'
              : isConnected
                ? 'text-success'
                : 'text-muted-foreground'
          }`}>
            {isSyncing
              ? 'Syncing now...'
              : isConnected
                ? `${leadsCount} leads available`
                : 'Not connected'
            }
          </p>
        </div>
        <div className={`p-2 rounded-full ${
          isSyncing
            ? 'bg-primary/10 text-primary'
            : isConnected
              ? 'bg-success/10 text-success'
              : 'bg-muted text-muted-foreground'
        }`}>
          {isSyncing ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : isConnected ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <Plug className="w-5 h-5" />
          )}
        </div>
      </div>

      {(isConnected || isSyncing) && (
        <div className="mt-4">
          {isSyncing ? (
            <div className="flex items-center gap-2 px-3 py-2 bg-primary/10 rounded-lg justify-center">
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
              <span className="text-xs font-bold text-primary">
                Syncing leads...
              </span>
            </div>
          ) : (
            <button
              onClick={onSync}
              className="w-full px-4 py-2 rounded-xl font-bold text-primary-foreground text-sm transition-all shadow-btn-3d bg-primary hover:bg-primary-hover"
            >
              <div className="flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4" />
                Sync Now
              </div>
            </button>
          )}
        </div>
      )}

      {!isConnected && !isSyncing && (
        <div className="mt-4">
          <button
            onClick={onConnect}
            className="w-full px-4 py-2 bg-muted hover:bg-muted/80 text-foreground font-bold text-sm rounded-xl border border-border transition-colors"
          >
            Connect First
          </button>
        </div>
      )}
    </div>
  )
}