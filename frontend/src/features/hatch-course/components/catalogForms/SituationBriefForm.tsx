'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import { HairlineField } from '../HairlineField'
import {
  editorDashedAddBtnClass,
  editorFieldLabel,
  editorInputClass,
  editorNestedCardClass,
  editorTextareaClass,
} from '../adminEditorStyles'
import {
  asNumber,
  asString,
  editorHintClass,
  isRecord,
  stableStringify,
  type CatalogBlockFormProps,
} from './catalogFormShared'

type ExpRow = { role: string; company: string; period: string }
type PillRow = { emoji: string; label: string }

type BriefFormState = {
  stageTitle: string
  stageIndex: string
  name: string
  headline: string
  about: string
  post1: string
  post2: string
  location: string
  connections: string
  url: string
  companyBanner: string
  experience: ExpRow[]
  stressLevel: string
  windowSeconds: string
  intelPills: PillRow[]
  hadStageIndex: boolean
  hadLocation: boolean
  hadConnections: boolean
  hadUrl: boolean
  hadCompanyBanner: boolean
  hadStressLevel: boolean
  hadWindowSeconds: boolean
  hadIntelPills: boolean
}

function parseState(content: Record<string, unknown>): BriefFormState {
  const profile = isRecord(content.profile) ? content.profile : {}
  const experienceRaw = Array.isArray(profile.experience) ? profile.experience : []
  const pillsRaw = Array.isArray(profile.intelPills) ? profile.intelPills : []
  return {
    stageTitle: asString(content.stageTitle),
    stageIndex:
      content.stageIndex == null || content.stageIndex === ''
        ? ''
        : String(asNumber(content.stageIndex, 0)),
    name: asString(profile.name),
    headline: asString(profile.headline),
    about: asString(profile.about),
    post1: asString(profile.post1),
    post2: asString(profile.post2),
    location: asString(profile.location),
    connections: asString(profile.connections),
    url: asString(profile.url),
    companyBanner: asString(profile.companyBanner),
    experience: experienceRaw.map((item) => {
      const row = isRecord(item) ? item : {}
      return {
        role: asString(row.role),
        company: asString(row.company),
        period: asString(row.period),
      }
    }),
    stressLevel:
      profile.stressLevel == null || profile.stressLevel === ''
        ? ''
        : String(asNumber(profile.stressLevel, 1)),
    windowSeconds:
      profile.windowSeconds == null || profile.windowSeconds === ''
        ? ''
        : String(asNumber(profile.windowSeconds, 0)),
    intelPills: pillsRaw.map((item) => {
      const row = isRecord(item) ? item : {}
      return { emoji: asString(row.emoji), label: asString(row.label) }
    }),
    hadStageIndex: 'stageIndex' in content && content.stageIndex != null,
    hadLocation: 'location' in profile,
    hadConnections: 'connections' in profile,
    hadUrl: 'url' in profile,
    hadCompanyBanner: 'companyBanner' in profile,
    hadStressLevel: 'stressLevel' in profile,
    hadWindowSeconds: 'windowSeconds' in profile,
    hadIntelPills: 'intelPills' in profile,
  }
}

function buildContent(
  base: Record<string, unknown>,
  state: BriefFormState,
  isVariant2: boolean,
): Record<string, unknown> {
  const origProfile = isRecord(base.profile) ? base.profile : {}
  const origExp = Array.isArray(origProfile.experience) ? origProfile.experience : []
  const origPills = Array.isArray(origProfile.intelPills) ? origProfile.intelPills : []

  const profile: Record<string, unknown> = {
    ...origProfile,
    name: state.name,
    headline: state.headline,
    about: state.about,
    post1: state.post1,
    post2: state.post2,
    experience: state.experience.map((exp, i) => {
      const orig = isRecord(origExp[i]) ? origExp[i] : {}
      return { ...orig, role: exp.role, company: exp.company, period: exp.period }
    }),
  }

  const setOptionalString = (
    key: string,
    value: string,
    had: boolean,
  ) => {
    if (value.trim() || had) profile[key] = value
    else delete profile[key]
  }

  setOptionalString('location', state.location, state.hadLocation)
  setOptionalString('connections', state.connections, state.hadConnections)
  setOptionalString('url', state.url, state.hadUrl)
  setOptionalString('companyBanner', state.companyBanner, state.hadCompanyBanner)

  if (isVariant2) {
    if (state.stressLevel !== '' || state.hadStressLevel) {
      profile.stressLevel = Number(state.stressLevel) || 1
    } else {
      delete profile.stressLevel
    }
    if (state.windowSeconds !== '' || state.hadWindowSeconds) {
      profile.windowSeconds = Number(state.windowSeconds) || 0
    } else {
      delete profile.windowSeconds
    }
    if (state.intelPills.length > 0 || state.hadIntelPills) {
      profile.intelPills = state.intelPills.map((pill, i) => {
        const orig = isRecord(origPills[i]) ? origPills[i] : {}
        return { ...orig, emoji: pill.emoji, label: pill.label }
      })
    } else {
      delete profile.intelPills
    }
  }

  const next: Record<string, unknown> = {
    ...base,
    stageTitle: state.stageTitle,
    profile,
  }

  if (state.stageIndex !== '' || state.hadStageIndex) {
    next.stageIndex = Number(state.stageIndex) || 0
  } else {
    delete next.stageIndex
  }

  return next
}

export function SituationBriefForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
  variant,
}: CatalogBlockFormProps & { variant: 'situation_brief' | 'situation_brief_2' }) {
  const isVariant2 = variant === 'situation_brief_2'
  const [state, setState] = useState(() => parseState(content))

  const draft = useMemo(() => buildContent(content, state, isVariant2), [content, isVariant2, state])
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setState(parseState(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const patch = (partial: Partial<BriefFormState>) => setState((prev) => ({ ...prev, ...partial }))

  return (
    <div className="space-y-4">
      <p className={editorHintClass}>
        {isVariant2
          ? 'Dossier Drop variant , includes urgency fields (stress, window, intel pills).'
          : 'LinkedIn-style prospect intel for pre-call research.'}
      </p>

      <HairlineField
        label="Stage title"
        value={state.stageTitle}
        onChange={(stageTitle) => patch({ stageTitle })}
        placeholder="Stage 1: Research Your Prospect"
      />

      <EditorField label="Stage index (optional)">
        <input
          type="number"
          min={0}
          className={cn(editorInputClass, 'max-w-[8rem]')}
          value={state.stageIndex}
          onChange={(e) => patch({ stageIndex: e.target.value, hadStageIndex: true })}
          placeholder="0"
        />
      </EditorField>

      <div className="space-y-3">
        <span className={editorFieldLabel}>Profile</span>
        <HairlineField label="Name" value={state.name} onChange={(name) => patch({ name })} placeholder="Rachel Kim" />
        <HairlineField
          label="Headline"
          value={state.headline}
          onChange={(headline) => patch({ headline })}
          placeholder="VP Sales | …"
        />
        <EditorField label="About">
          <EditorExpandableTextarea
            modalTitle="About"
            className={editorTextareaClass}
            rows={3}
            value={state.about}
            onChange={(e) => patch({ about: e.target.value })}
          />
        </EditorField>
        <EditorField label="Post 1">
          <EditorExpandableTextarea
            modalTitle="Post 1"
            className={editorTextareaClass}
            rows={2}
            value={state.post1}
            onChange={(e) => patch({ post1: e.target.value })}
          />
        </EditorField>
        <EditorField label="Post 2">
          <EditorExpandableTextarea
            modalTitle="Post 2"
            className={editorTextareaClass}
            rows={2}
            value={state.post2}
            onChange={(e) => patch({ post2: e.target.value })}
          />
        </EditorField>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <HairlineField
            label="Location (optional)"
            value={state.location}
            onChange={(location) => patch({ location, hadLocation: true })}
          />
          <HairlineField
            label="Connections (optional)"
            value={state.connections}
            onChange={(connections) => patch({ connections, hadConnections: true })}
          />
          <HairlineField
            label="Profile URL (optional)"
            value={state.url}
            onChange={(url) => patch({ url, hadUrl: true })}
          />
          <HairlineField
            label="Company banner (optional)"
            value={state.companyBanner}
            onChange={(companyBanner) => patch({ companyBanner, hadCompanyBanner: true })}
          />
        </div>
      </div>

      <div className="space-y-2">
        <span className={editorFieldLabel}>Experience</span>
        {state.experience.map((exp, idx) => (
          <div key={idx} className={cn(editorNestedCardClass, 'space-y-2 p-3')}>
            <div className="flex justify-end">
              <button
                type="button"
                className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                onClick={() =>
                  patch({ experience: state.experience.filter((_, i) => i !== idx) })
                }
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <input
              className={editorInputClass}
              value={exp.role}
              onChange={(e) => {
                const role = e.target.value
                patch({
                  experience: state.experience.map((row, i) => (i === idx ? { ...row, role } : row)),
                })
              }}
              placeholder="Role"
            />
            <input
              className={editorInputClass}
              value={exp.company}
              onChange={(e) => {
                const company = e.target.value
                patch({
                  experience: state.experience.map((row, i) =>
                    i === idx ? { ...row, company } : row,
                  ),
                })
              }}
              placeholder="Company"
            />
            <input
              className={editorInputClass}
              value={exp.period}
              onChange={(e) => {
                const period = e.target.value
                patch({
                  experience: state.experience.map((row, i) =>
                    i === idx ? { ...row, period } : row,
                  ),
                })
              }}
              placeholder="2023 , Present"
            />
          </div>
        ))}
        <button
          type="button"
          className={editorDashedAddBtnClass}
          onClick={() =>
            patch({ experience: [...state.experience, { role: '', company: '', period: '' }] })
          }
        >
          <Plus className="mr-1 inline size-3.5" />
          Add experience
        </button>
      </div>

      {isVariant2 ? (
        <div className="space-y-3 rounded-xl bg-[color:var(--s2)] p-3">
          <span className={editorFieldLabel}>Urgency (situation_brief_2)</span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <EditorField label="Stress level (1 to 5)">
              <input
                type="number"
                min={1}
                max={5}
                className={editorInputClass}
                value={state.stressLevel}
                onChange={(e) => patch({ stressLevel: e.target.value, hadStressLevel: true })}
              />
            </EditorField>
            <EditorField label="Window (seconds)">
              <input
                type="number"
                min={0}
                className={editorInputClass}
                value={state.windowSeconds}
                onChange={(e) => patch({ windowSeconds: e.target.value, hadWindowSeconds: true })}
              />
            </EditorField>
          </div>
          <div className="space-y-2">
            <span className={editorFieldLabel}>Intel pills</span>
            {state.intelPills.map((pill, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  className={cn(editorInputClass, 'w-16')}
                  value={pill.emoji}
                  onChange={(e) => {
                    const emoji = e.target.value
                    patch({
                      intelPills: state.intelPills.map((p, i) =>
                        i === idx ? { ...p, emoji } : p,
                      ),
                      hadIntelPills: true,
                    })
                  }}
                  placeholder="⏰"
                />
                <input
                  className={cn(editorInputClass, 'flex-1')}
                  value={pill.label}
                  onChange={(e) => {
                    const label = e.target.value
                    patch({
                      intelPills: state.intelPills.map((p, i) =>
                        i === idx ? { ...p, label } : p,
                      ),
                      hadIntelPills: true,
                    })
                  }}
                  placeholder="Board meeting Friday"
                />
                <button
                  type="button"
                  className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                  onClick={() =>
                    patch({
                      intelPills: state.intelPills.filter((_, i) => i !== idx),
                      hadIntelPills: true,
                    })
                  }
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              className={editorDashedAddBtnClass}
              onClick={() =>
                patch({
                  intelPills: [...state.intelPills, { emoji: '', label: '' }],
                  hadIntelPills: true,
                })
              }
            >
              <Plus className="mr-1 inline size-3.5" />
              Add intel pill
            </button>
          </div>
        </div>
      ) : null}

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
