'use client'

import {
  Check,
  Lock,
  Loader2,
  RefreshCw,
  Settings,
  Plus,
  Key,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react'
import type { Integration } from '@/lib/types/integrations'
import { SyncAlert } from '@/components/integrations/SyncAlert'
import { HATCH_COMMAND_LIGHT_PANEL_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'
import styles from './IntegrationCard.module.css'

export type SyncUiState = 'idle' | 'syncing' | 'done'

export type IntegrationCardProps = {
  integration: Integration
  isManualSyncing: boolean
  isConnecting: boolean
  syncUi: SyncUiState
  onSync: () => void
  onConnect: () => void
  onManage: () => void
  onMapFields?: () => void
  onLearnMore?: () => void
  showFubInput: boolean
  fubApiKey: string
  showFubKeyText: boolean
  onFubApiKeyChange: (v: string) => void
  onFubKeyVisibilityToggle: () => void
  onFubCancel: () => void
}

export function IntegrationCard({
  integration: d,
  isManualSyncing,
  isConnecting,
  syncUi,
  onSync,
  onConnect,
  onManage,
  onMapFields,
  onLearnMore,
  showFubInput,
  fubApiKey,
  showFubKeyText,
  onFubApiKeyChange,
  onFubKeyVisibilityToggle,
  onFubCancel,
}: IntegrationCardProps) {
  const isLiveSyncing = isManualSyncing || syncUi === 'syncing'
  const connected = d.status === 'connected' || d.status === 'connected_warning'
  const warn = d.status === 'connected_warning'

  const leadsHighlight = connected && (d.leadsCount === 0 || d.leadsCount === null)
  const staleLabel = d.isStale

  return (
    <article
      className={cn(
        HATCH_COMMAND_LIGHT_PANEL_CLASS,
        'flex min-h-0 flex-col !rounded-2xl !p-6 !shadow-sm ring-0',
        warn && 'ring-1 ring-amber-500/25',
      )}
    >
      <div className={styles.head}>
        <div
          className={styles.logo}
          style={{
            background: d.logoBg,
            color: d.logoColor,
            borderColor: d.logoBorder,
          }}
        >
          {d.logoInitials}
        </div>
        <div className={styles.headText}>
          <h3 className={styles.name}>{d.name}</h3>
          <div className={styles.statusRow}>
            {warn ? <AlertTriangle className={styles.warnIcon} aria-hidden /> : null}
            <span
              className={`${styles.pill} ${
                connected ? (warn ? styles.pillWarn : styles.pillOk) : styles.pillOff
              }`}
            >
              {connected ? (warn ? 'Needs attention' : 'Connected') : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>

      <p className={styles.desc}>{d.description}</p>

      {warn && d.syncWarning ? <SyncAlert message={d.syncWarning} /> : null}

      <div className={styles.stats}>
        <div>
          <span className={styles.statLabel}>Last sync</span>
          <span className={`${styles.statVal} ${staleLabel ? styles.statStale : ''}`}>{d.lastSyncAgo}</span>
        </div>
        <div>
          <span className={styles.statLabel}>{d.leadsLabel}</span>
          <span className={`${styles.statVal} ${leadsHighlight ? styles.statStale : ''}`}>
            {d.leadsCount ?? '0'}
          </span>
        </div>
      </div>
      {d.statsExplainer ? <p className={styles.explainer}>{d.statsExplainer}</p> : null}
      {leadsHighlight && connected ? (
        <button type="button" className={styles.mapCta} onClick={onMapFields}>
          Configure mapping →
        </button>
      ) : null}

      <ul className={styles.features}>
        {d.features.map((f) => (
          <li key={f.label} className={`${styles.feat} ${f.needsConfig ? styles.featCfg : ''}`}>
            {f.unlocked ? (
              <Check className={styles.featIconOk} aria-hidden />
            ) : f.needsConfig ? (
              <Lock className={styles.featIconAmb} aria-hidden />
            ) : (
              <Lock className={styles.featIconLock} aria-hidden />
            )}
            <span>{f.label}</span>
          </li>
        ))}
      </ul>

      {d.isApiKeyProvider && showFubInput && !connected ? (
        <div className={styles.fubBox}>
          <p className={styles.fubHint}>
            Find your key in <strong>FUB Admin → Settings → API</strong>
          </p>
          <div className={styles.fubRow}>
            <input
              type={showFubKeyText ? 'text' : 'password'}
              className={styles.fubInput}
              placeholder="fub-xxxxxxxxxxxxxxxx"
              value={fubApiKey}
              onChange={(e) => onFubApiKeyChange(e.target.value)}
              autoFocus
            />
            <button type="button" className={styles.fubEye} onClick={onFubKeyVisibilityToggle}>
              {showFubKeyText ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
      ) : null}

      <div className={cn(styles.actions, !connected && styles.actionsDisconnected)}>
        {connected ? (
          <>
            {warn ? (
              <button
                type="button"
                className={styles.btnWarn}
                onClick={onSync}
                disabled={isLiveSyncing || syncUi === 'done'}
              >
                {isLiveSyncing ? (
                  <>
                    <Loader2 className={`${styles.spin} h-4 w-4`} aria-hidden />
                    Syncing…
                  </>
                ) : syncUi === 'done' ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden />
                    Synced ✓
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" aria-hidden />
                    Sync now
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                className={styles.btnSyncHealthy}
                onClick={onSync}
                disabled={isLiveSyncing || syncUi === 'done'}
              >
                {isLiveSyncing ? (
                  <>
                    <Loader2 className={`${styles.spin} h-4 w-4`} aria-hidden />
                    Syncing…
                  </>
                ) : syncUi === 'done' ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden />
                    Synced ✓
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" aria-hidden />
                    Sync now
                  </>
                )}
              </button>
            )}
            <button type="button" className={styles.btnGhost} onClick={onMapFields}>
              Map fields
            </button>
            <button type="button" className={styles.btnIcon} onClick={onManage} aria-label="CRM settings">
              <Settings className="h-4 w-4" />
            </button>
          </>
        ) : (
          <>
            <button type="button" className={styles.btnPrimary} onClick={onConnect} disabled={isConnecting}>
              {isConnecting ? (
                <>
                  <Loader2 className={`${styles.spin} h-4 w-4`} aria-hidden />
                  Connecting…
                </>
              ) : d.isApiKeyProvider && showFubInput ? (
                <>
                  <Key className="h-4 w-4" aria-hidden />
                  Submit key
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden />
                  Connect CRM
                </>
              )}
            </button>
            {d.isApiKeyProvider && showFubInput ? (
              <button type="button" className={styles.btnGhost} onClick={onFubCancel}>
                Cancel
              </button>
            ) : (
              <button type="button" className={styles.btnGhost} onClick={onLearnMore}>
                Learn more
              </button>
            )}
          </>
        )}
      </div>
    </article>
  )
}
