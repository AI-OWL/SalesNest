import { authFetch } from '@/lib/api/authFetch'
import type {
  CompanyDnaWire,
  LibraryCourseJobStatusWire,
  LibraryHatchWizardExtractResponseWire,
  LibraryHatchWizardStepRequestWire,
  LibraryHatchWizardStepResponseWire,
  ModuleSuggestion,
} from '@/types/companyDna'

const BASE = '/api/company-dna'

export async function fetchCompanyDna() {
  return authFetch<CompanyDnaWire>(BASE)
}

export async function patchCompanyDna(body: Record<string, unknown>) {
  return authFetch<CompanyDnaWire>(BASE, { method: 'PATCH', body: JSON.stringify(body) })
}

export async function postRegenerateDna() {
  return authFetch<{ job_id: string }>(`${BASE}/regenerate`, { method: 'POST' })
}

export async function fetchDnaJob(jobId: string) {
  return authFetch<Record<string, unknown>>(`${BASE}/jobs/${encodeURIComponent(jobId)}`)
}

export async function analyzeDnaFile(file: File) {
  const fd = new FormData()
  fd.set('file', file)
  return authFetch<{ company_dna: CompanyDnaWire; extracted_sections: string[]; new_objections_found: number }>(
    `${BASE}/analyze-file`,
    { method: 'POST', body: fd },
  )
}

export async function addDnaText(text: string, label?: string) {
  return authFetch<CompanyDnaWire>(`${BASE}/add-text`, {
    method: 'POST',
    body: JSON.stringify({ text, label: label ?? null }),
  })
}

export async function addDnaUrl(url: string) {
  const trimmed = url.trim()
  return authFetch<CompanyDnaWire>(`${BASE}/add-url`, {
    method: 'POST',
    body: JSON.stringify({ url: trimmed }),
  })
}

export async function fetchModuleSuggestions() {
  return authFetch<ModuleSuggestion[]>(`${BASE}/module-suggestions`)
}

/** Multipart: starts async job — poll with {@link fetchLibraryCourseJob}. */
export async function postStartLibraryCourseJob(formData: FormData) {
  return authFetch<{ job_id: string }>(`${BASE}/generate-library-course/start`, {
    method: 'POST',
    body: formData,
  })
}

export async function fetchLibraryCourseJob(jobId: string) {
  return authFetch<LibraryCourseJobStatusWire>(
    `${BASE}/generate-library-course/jobs/${encodeURIComponent(jobId)}`,
  )
}

export async function postLibraryHatchWizardStep(body: LibraryHatchWizardStepRequestWire) {
  return authFetch<LibraryHatchWizardStepResponseWire>(`${BASE}/library-hatch-wizard/step`, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: 90000,
  })
}

export async function postLibraryHatchWizardExtractDocument(file: File) {
  const fd = new FormData()
  fd.set('file', file)
  return authFetch<LibraryHatchWizardExtractResponseWire>(`${BASE}/library-hatch-wizard/extract-document`, {
    method: 'POST',
    body: fd,
    timeoutMs: 120000,
  })
}

export async function updateDnaSection(sectionKey: string, content: unknown) {
  return authFetch<CompanyDnaWire>(`${BASE}/section/${encodeURIComponent(sectionKey)}`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  })
}
