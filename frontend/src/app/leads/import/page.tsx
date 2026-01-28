'use client'

import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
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

interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

export default function ImportLeadsPage() {
  const router = useRouter()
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
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  //  Track which provider completed sync for redirect
  const [completedSyncProvider, setCompletedSyncProvider] = useState<string | null>(null)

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

  const parseCSV = (content: string): ParsedCSV => {
    const lines = content.split('\n').filter(line => line.trim())
    if (lines.length === 0) return { headers: [], rows: [] }
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''))
    const rows = lines.slice(1).map(line => {
      return line.split(',').map(v => v.trim().replace(/^"|"$/g, ''))
    })
    return { headers, rows }
  }

  const handleFile = useCallback(async (selectedFile: File) => {
    setError(null)
    setFile(selectedFile)
    try {
      const content = await selectedFile.text()
      const parsed = parseCSV(content)
      if (parsed.headers.length === 0 || parsed.rows.length === 0) throw new Error('CSV is empty')
      setParsedData(parsed)
    } catch (err) {
      setError('Failed to parse CSV'); setFile(null); setParsedData(null)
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
    if (parsedData && file) {
      sessionStorage.setItem('csvData', JSON.stringify(parsedData))
      sessionStorage.setItem('csvFileName', file.name)
      router.push('/leads/import/select')
    }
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
        <div className="h-full flex flex-col overflow-hidden"
          style={{ background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)' }}>
          
          <div className="px-8 py-6 flex-shrink-0">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/leads')}
                className="rounded-full w-12 h-12"
                style={{ background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)', color: 'white' }}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <h1 className="text-3xl font-bold" style={{ color: '#9358ED' }}>IMPORT LEADS</h1>
            </div>
          </div>

          <div className="px-8 flex-shrink-0">
            <div className="flex gap-1">
              <button
                onClick={() => setActiveTab('csv')}
                className={`flex items-center gap-2 px-6 py-3 font-bold text-sm transition-all ${activeTab === 'csv' ? 'text-white' : 'text-gray-400 bg-transparent'}`}
                style={{
                  background: activeTab === 'csv' ? 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)' : 'transparent',
                  borderTopLeftRadius: '12px', borderTopRightRadius: '12px'
                }}
              >
                <Upload className="w-4 h-4" /> CSV Upload
              </button>
              
              <button
                onClick={() => setActiveTab('crm')}
                className={`flex items-center gap-2 px-6 py-3 font-bold text-sm transition-all ${activeTab === 'crm' ? 'text-white' : 'text-gray-400 bg-transparent'}`}
                style={{
                  background: activeTab === 'crm' ? 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)' : 'transparent',
                  borderTopLeftRadius: '12px', borderTopRightRadius: '12px'
                }}
              >
                <Plug className="w-4 h-4" /> CRM Sync
              </button>
            </div>
          </div>

          <div className="flex-1 px-8 pb-8 min-h-0">
            <div className="bg-white h-full rounded-2xl p-8 shadow-sm border-2 flex flex-col overflow-auto"
              style={{ borderColor: '#9358ED', borderTopLeftRadius: '0px' }}>
              
              {activeTab === 'csv' ? (
                <div className="flex flex-col h-full">
                  <div className="flex-shrink-0">
                    <h3 className="text-sm font-bold text-gray-900 mb-4 uppercase">UPLOAD CSV FILE</h3>
                    <div
                      className={`border-2 border-dashed rounded-xl ${parsedData ? 'py-10' : 'py-16'} px-12 text-center transition-all ${dragActive ? 'bg-purple-50' : 'bg-white'}`}
                      style={{ borderColor: dragActive ? '#9358ED' : '#d1d5db' }}
                      onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}
                    >
                      <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
                      <p className="text-gray-900 font-semibold mb-1 text-base">Drop your CSV file here or click to browse</p>
                      <p className="text-sm text-gray-400 mb-6">or click to browse</p>
                      <button onClick={() => fileInputRef.current?.click()} className="px-8 py-3 rounded-lg font-bold text-white transition-all shadow-md text-sm" style={{ background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)' }}>
                        {parsedData ? 'Change CSV File' : 'Select CSV file'}
                      </button>
                      {error && <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>}
                    </div>
                  </div>

                  {parsedData && (
                    <div className="mt-6 p-4 rounded-xl border-2 bg-blue-50 flex items-center justify-between flex-shrink-0" style={{ borderColor: '#BFDBFE' }}>
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center border" style={{ borderColor: '#BFDBFE' }}>
                          <FileText className="w-6 h-6" style={{ color: '#9358ED' }} />
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 text-sm">File Name</h3>
                          <p className="text-xs text-gray-500">{parsedData.rows.length} rows, {parsedData.headers.length} columns</p>
                        </div>
                      </div>
                      <div className="bg-white px-4 py-2 rounded-lg shadow-sm border" style={{ borderColor: '#BFDBFE' }}>
                        <span className="font-bold text-sm text-gray-900">{parsedData.rows.length} Leads</span>
                      </div>
                    </div>
                  )}

                  {parsedData ? (
                    <div className="mt-8 flex justify-center">
                      <button onClick={handleNext} className="px-20 py-3 rounded-full font-bold text-lg flex items-center gap-3 transition-all shadow-lg hover:shadow-xl" style={{ background: 'white', border: '3px solid #9358ED', color: '#1f2937' }}>
                        NEXT <ChevronRight className="w-6 h-6" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-8 flex-shrink-0">
                      <h3 className="text-sm font-bold text-gray-900 mb-4 uppercase">REQUIRED CSV COLUMNS:</h3>
                      <div className="grid grid-cols-3 gap-4">
                        {['Name', 'Company', 'Role', 'Email', 'Phone', 'LinkedIn URL'].map(column => (
                          <div key={column} className="px-4 py-4 rounded-lg text-center text-sm font-semibold" style={{ background: 'linear-gradient(135deg, #F3E8FF 0%, #EDE9FE 100%)', color: '#4b5563' }}>{column}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* FIXED CRM SYNC SECTION */
                <div className="flex flex-col h-full animate-in fade-in duration-300">
                  <div className="flex-shrink-0 mb-8">
                    <h3 className="text-sm font-bold text-gray-900 mb-4 uppercase tracking-wider">SYNC FROM CRM</h3>
                    <p className="text-sm text-gray-500 font-medium">
                      {manualSyncingId 
                        ? 'Syncing leads from your CRM. Please wait...'
                        : 'Click "Sync Now" button to import leads from your connected CRM.'
                      }
                    </p>
                  </div>

                  {loading ? (
                    <div className="flex-1 flex items-center justify-center"><Loader2 className="w-10 h-10 text-[#9358ED] animate-spin" /></div>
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
      className={`p-6 rounded-2xl border-2 transition-all ${
        isSyncing
          ? 'bg-purple-50/50 border-purple-300 animate-pulse' 
          : isConnected 
            ? 'bg-green-50/50 border-green-200 shadow-sm' 
            : 'bg-gray-50 border-gray-100 opacity-60'
      }`}
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h4 className="font-bold text-gray-900">{name}</h4>
          <p className={`text-xs font-bold mt-1 ${
            isSyncing 
              ? 'text-purple-600' 
              : isConnected 
                ? 'text-green-600' 
                : 'text-gray-400'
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
            ? 'bg-purple-100 text-purple-600' 
            : isConnected 
              ? 'bg-green-100 text-green-600' 
              : 'bg-gray-200 text-gray-400'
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
      
      {/* EXPLICIT SYNC BUTTON */}
      {(isConnected || isSyncing) && (
        <div className="mt-4">
          {isSyncing ? (
            <div className="flex items-center gap-2 px-3 py-2 bg-purple-100 rounded-lg justify-center">
              <Loader2 className="w-4 h-4 text-purple-600 animate-spin" />
              <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">
                Syncing leads...
              </span>
            </div>
          ) : (
            <button
              onClick={onSync}
              className="w-full px-4 py-2 rounded-lg font-bold text-white text-sm transition-all shadow-sm hover:shadow-md"
              style={{ background: 'linear-gradient(135deg, #9358ED 0%, #7c3aed 100%)' }}
            >
              <div className="flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4" />
                Sync Now
              </div>
            </button>
          )}
        </div>
      )}

      {/* CONNECT BUTTON FOR UNCONNECTED CRMs - Hide when syncing */}
      {!isConnected && !isSyncing && (
        <div className="mt-4">
          <button
            onClick={onConnect}
            className="w-full px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold text-sm rounded-lg transition-colors"
          >
            Connect First
          </button>
        </div>
      )}
    </div>
  )
}