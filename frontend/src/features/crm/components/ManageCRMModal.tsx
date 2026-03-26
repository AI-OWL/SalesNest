'use client'

import { useState } from 'react'
import { X, Settings as SettingsIcon, Zap, AlertTriangle, Loader2 } from 'lucide-react'
import type { CRMProvider, CRMConnection } from '@/types'

interface ManageCRMModalProps {
  isOpen: boolean
  onClose: () => void
  connection: CRMConnection
  provider: CRMProvider
  onDisconnect: () => Promise<void>
  onUpdateSettings: (settings: CRMSettings) => Promise<void>
}

interface CRMSettings {
  autoSync: boolean
  syncFrequency: string
}

export function ManageCRMModal({
  isOpen,
  onClose,
  connection,
  provider,
  onDisconnect,
  onUpdateSettings
}: ManageCRMModalProps) {
  const [activeTab, setActiveTab] = useState<'settings' | 'advanced'>('settings')
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false)
  
  // Loading states for animations
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // Safe access to potentially missing fields in the connection object
  const [autoSync, setAutoSync] = useState(
    'auto_sync_enabled' in connection ? (connection as any).auto_sync_enabled : false
  )
  const [syncFrequency, setSyncFrequency] = useState(
    'sync_frequency' in connection ? (connection as any).sync_frequency : 'Every 1 hour'
  )

  if (!isOpen) return null

  const handleSaveSettings = async () => {
    setIsSaving(true)
    try {
      await onUpdateSettings({ autoSync, syncFrequency })
      onClose()
    } catch (error) {
      console.error('Failed to save settings:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDisconnect = async () => {
    setIsDeleting(true)
    try {
      await onDisconnect()
      setShowDisconnectConfirm(false)
      onClose()
    } catch (error) {
      console.error('Failed to disconnect:', error)
    } finally {
      setIsDeleting(false)
    }
  }

  const formatTimeAgo = (dateString?: string) => {
    if (!dateString) return 'Never'
    const date = new Date(dateString)
    const now = new Date()
    const diffInHours = Math.abs(now.getTime() - date.getTime()) / 36e5
    
    if (diffInHours < 1) return 'Just now'
    if (diffInHours < 24) return `${Math.floor(diffInHours)}h ago`
    return `${Math.floor(diffInHours / 24)} days ago`
  }

  const getConnectionHealth = () => {
    return {
      apiStatus: connection.status === 'connected' ? 'Healthy' : 'Error',
      rateLimit: '2,847 / 5,000',
      uptime: '99.8%'
    }
  }

  const health = getConnectionHealth()

  return (
    <>
      {/* Main Management Modal */}
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div 
          className="bg-card rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-border">
            <h2 className="text-xl font-bold text-foreground tracking-tight uppercase">
              MANAGE {provider.toUpperCase()}
            </h2>
            <button 
              onClick={onClose}
              className="p-2 text-muted-foreground hover:text-muted-foreground hover:bg-muted rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Current Stats Banner */}
          <div className="p-6 grid grid-cols-4 gap-4">
            <div className="bg-primary/5 rounded-xl p-4 border border-primary/10">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Status</p>
              <p className="text-lg font-bold text-green-600">Connected</p>
            </div>
            <div className="bg-primary/5 rounded-xl p-4 border border-primary/10">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Leads</p>
              <p className="text-lg font-bold text-foreground">{connection.last_sync_leads_count || 0}</p>
            </div>
            <div className="bg-primary/5 rounded-xl p-4 border border-primary/10">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Last Sync</p>
              <p className="text-lg font-bold text-foreground">{formatTimeAgo(connection.last_sync_at)}</p>
            </div>
            <div className="bg-primary/5 rounded-xl p-4 border border-primary/10">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Frequency</p>
              <p className="text-lg font-bold text-foreground">{syncFrequency.replace('Every ', '')}</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="px-6">
            <div className="flex gap-2">
              <button
                onClick={() => setActiveTab('settings')}
                className={`flex-1 py-3 px-6 rounded-t-xl font-semibold text-sm transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-primary text-white'
                    : 'bg-transparent text-muted-foreground hover:text-primary'
                }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <SettingsIcon className="w-4 h-4" />
                  Settings
                </div>
              </button>
              <button
                onClick={() => setActiveTab('advanced')}
                className={`flex-1 py-3 px-6 rounded-t-xl font-semibold text-sm transition-colors ${
                  activeTab === 'advanced'
                    ? 'bg-primary text-white'
                    : 'bg-transparent text-muted-foreground hover:text-primary'
                }`}
              >
                <div className="flex items-center justify-center gap-2">
                  <Zap className="w-4 h-4" />
                  Advanced
                </div>
              </button>
            </div>
          </div>

          {/* Tab Viewport */}
          <div className="p-6 min-h-[300px]">
            {activeTab === 'settings' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wide">
                    SYNC CONFIGURATION
                  </h3>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => setAutoSync(e.target.checked)}
                      className="mt-1 w-4 h-4 text-primary rounded focus:ring-ring"
                    />
                    <div className="flex-1">
                      <p className="font-semibold text-foreground text-sm">Enable automatic synchronization</p>
                      <p className="text-xs text-muted-foreground mt-1">Sync data automatically at regular intervals</p>
                    </div>
                  </label>
                </div>

                <div>
                  <label className="text-sm font-semibold text-foreground block mb-2">Sync Frequency</label>
                  <select
                    value={syncFrequency}
                    onChange={(e) => setSyncFrequency(e.target.value)}
                    disabled={!autoSync}
                    className="w-full px-4 py-3 rounded-xl border border-border outline-none text-sm disabled:bg-muted disabled:text-muted-foreground"
                  >
                    <option>Every 15 minutes</option>
                    <option>Every 30 minutes</option>
                    <option>Every 1 hour</option>
                    <option>Every 3 hours</option>
                    <option>Every 24 hours</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'advanced' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wide">CONNECTION HEALTH</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">API Status</span>
                      <span className={health.apiStatus === 'Healthy' ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>{health.apiStatus}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Uptime</span>
                      <span className="text-foreground font-bold">{health.uptime}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-destructive/25 bg-destructive/10 p-4">
                  <div className="flex gap-3 mb-3">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                    <div>
                      <h4 className="font-bold text-sm text-foreground">Disconnect CRM</h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">Stop syncing and remove access to accounts.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowDisconnectConfirm(true)}
                    className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-lg text-sm transition-colors"
                  >
                    Disconnect CRM
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-6 pt-0 flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-3 rounded-xl border border-border font-bold text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveSettings}
              disabled={isSaving}
              className="flex-1 px-4 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold shadow-lg flex items-center justify-center gap-2 disabled:bg-primary/40"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isSaving ? 'Saving Changes...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      {/* Nested Disconnect Confirmation Modal */}
      {showDisconnectConfirm && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
          onClick={() => !isDeleting && setShowDisconnectConfirm(false)}
        >
          <div 
            className="bg-card rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-bold text-foreground tracking-tight uppercase">Confirm Disconnect</h2>
              <button onClick={() => setShowDisconnectConfirm(false)} className="p-2"><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>

            <div className="p-6">
              <div className="rounded-xl border border-destructive/25 bg-destructive/10 p-4 mb-6">
                <p className="font-bold text-foreground text-sm mb-2">Are you sure you want to disconnect {provider}?</p>
                <ul className="text-xs text-foreground space-y-1 list-disc list-inside">
                  <li>Automatic syncing will stop immediately.</li>
                  <li>Access to lead data will be revoked.</li>
                  <li>Stored credentials will be deleted.</li>
                </ul>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowDisconnectConfirm(false)}
                  disabled={isDeleting}
                  className="flex-1 px-4 py-3 rounded-xl border border-border font-bold text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDisconnect}
                  disabled={isDeleting}
                  className="flex-1 px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition-all flex items-center justify-center gap-2 disabled:bg-red-400"
                >
                  {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                  {isDeleting ? 'Disconnecting...' : 'Yes, Disconnect'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}