/**
 * Shared CSV lead import rules: required columns and row-level checks.
 */

import type { LeadCreate } from '@/types'

export interface ParsedLeadCsv {
  headers: string[]
  rows: string[][]
}

/** Maps CSV header names to SalesNest lead fields (by exact header string from file). */
export interface LeadCsvColumnMapping {
  first_name?: string
  last_name?: string
  /** Single column containing full name when first/last are not split */
  full_name?: string
  email?: string
  phone?: string
  company_name?: string
  job_title?: string
  linkedin_url?: string
}

/** Strip BOM / trim so "name" matches Excel-exported "\ufeffname" headers. */
export function normalizeCsvHeaderLabel(h: string): string {
  return h.replace(/^\ufeff/, '').trim()
}

export function getLeadCsvColumnMapping(headers: string[]): LeadCsvColumnMapping {
  const mapping: LeadCsvColumnMapping = {}
  const headerLower = headers.map(h => normalizeCsvHeaderLabel(h).toLowerCase())

  const firstNameIdx = headerLower.findIndex(
    h =>
      (h.includes('first') && h.includes('name')) ||
      h === 'firstname' ||
      h === 'first_name'
  )
  if (firstNameIdx >= 0) mapping.first_name = headers[firstNameIdx]

  const lastNameIdx = headerLower.findIndex(
    h =>
      (h.includes('last') && h.includes('name')) ||
      h === 'lastname' ||
      h === 'last_name'
  )
  if (lastNameIdx >= 0) mapping.last_name = headers[lastNameIdx]

  if (!mapping.first_name) {
    const fullNameIdx = headerLower.findIndex(
      h =>
        h === 'name' ||
        h === 'fullname' ||
        h === 'full name' ||
        h === 'contact name' ||
        h === 'contact' ||
        h === 'full_name'
    )
    if (fullNameIdx >= 0) mapping.full_name = headers[fullNameIdx]
  }

  const emailIdx = headerLower.findIndex(h => h.includes('email'))
  if (emailIdx >= 0) mapping.email = headers[emailIdx]

  const phoneIdx = headerLower.findIndex(
    h => h.includes('phone') || h.includes('tel') || h.includes('mobile')
  )
  if (phoneIdx >= 0) mapping.phone = headers[phoneIdx]

  const companyIdx = headerLower.findIndex(
    h =>
      h.includes('company') ||
      h.includes('organization') ||
      h.includes('organisation') ||
      h.includes('business')
  )
  if (companyIdx >= 0) mapping.company_name = headers[companyIdx]

  const titleIdx = headerLower.findIndex(h => {
    if (h.includes('subtitle')) return false
    return (
      h.includes('title') ||
      h.includes('position') ||
      h.includes('role') ||
      h === 'job'
    )
  })
  if (titleIdx >= 0) mapping.job_title = headers[titleIdx]

  const linkedinIdx = headerLower.findIndex(h => h.includes('linkedin'))
  if (linkedinIdx >= 0) mapping.linkedin_url = headers[linkedinIdx]

  return mapping
}

/** Required column headers: Email, Name (or first/last/full name), Company. */
export function getMissingRequiredCsvFields(mapping: LeadCsvColumnMapping): string[] {
  const missing: string[] = []
  if (!mapping.email) missing.push('Email')
  if (!mapping.first_name && !mapping.full_name) missing.push('Name')
  if (!mapping.company_name) missing.push('Company')
  return missing
}

export function formatMissingRequiredHeadersMessage(missing: string[]): string {
  const list = missing.join(', ')
  return `Missing required field(s): ${list}. Please upload a CSV that includes columns for email, name, and company (e.g. headers: email, name, company).`
}

export interface CsvUploadSummary {
  /** Human-readable mapped columns, e.g. `Name (name)` */
  detectedLabels: string[]
  /** Short bullet messages for the UI */
  messages: string[]
}

/** Shown on the import screen immediately after a file passes validation. */
export function getCsvUploadSummary(
  headers: string[],
  validRowCount: number,
  totalRows: number
): CsvUploadSummary {
  const m = getLeadCsvColumnMapping(headers)
  const detectedLabels: string[] = []
  if (m.email) detectedLabels.push(`Email ("${m.email}")`)
  if (m.full_name) detectedLabels.push(`Name ("${m.full_name}")`)
  else {
    if (m.first_name) detectedLabels.push(`First name ("${m.first_name}")`)
    if (m.last_name) detectedLabels.push(`Last name ("${m.last_name}")`)
  }
  if (m.company_name) detectedLabels.push(`Company ("${m.company_name}")`)
  if (m.job_title) detectedLabels.push(`Role ("${m.job_title}")`)
  if (m.phone) detectedLabels.push(`Phone ("${m.phone}")`)
  if (m.linkedin_url) detectedLabels.push(`LinkedIn ("${m.linkedin_url}")`)

  const messages: string[] = []
  messages.push(
    `${validRowCount} of ${totalRows} row${totalRows === 1 ? '' : 's'} ${validRowCount === 1 ? 'is' : 'are'} ready to import (each row needs email, name, and company).`
  )
  if (validRowCount < totalRows) {
    messages.push(
      `${totalRows - validRowCount} row${totalRows - validRowCount === 1 ? '' : 's'} will be skipped — missing email, name, or company.`
    )
  }

  return { detectedLabels, messages }
}

function cell(
  row: string[],
  headers: string[],
  headerKey?: string
): string {
  if (!headerKey) return ''
  const i = headers.indexOf(headerKey)
  if (i < 0 || i >= row.length) return ''
  return (row[i] ?? '').trim()
}

export function buildLeadFromCsvRow(
  row: string[],
  headers: string[],
  mapping: LeadCsvColumnMapping
): LeadCreate {
  const lead: LeadCreate = {}

  if (mapping.full_name) {
    const raw = cell(row, headers, mapping.full_name)
    const parts = raw.split(/\s+/).filter(Boolean)
    lead.first_name = parts[0] || undefined
    lead.last_name = parts.slice(1).join(' ') || undefined
  } else {
    const fn = cell(row, headers, mapping.first_name)
    const ln = cell(row, headers, mapping.last_name)
    if (fn) lead.first_name = fn
    if (ln) lead.last_name = ln
  }

  const em = cell(row, headers, mapping.email)
  if (em) lead.email = em

  const ph = cell(row, headers, mapping.phone)
  if (ph) lead.phone = ph

  const co = cell(row, headers, mapping.company_name)
  if (co) lead.company_name = co

  const job = cell(row, headers, mapping.job_title)
  if (job) lead.job_title = job

  const li = cell(row, headers, mapping.linkedin_url)
  if (li) lead.linkedin_url = li

  return lead
}

export function rowMeetsRequiredLeadFields(lead: LeadCreate): boolean {
  const emailOk = Boolean(lead.email?.trim())
  const nameOk = Boolean(lead.first_name?.trim() || lead.last_name?.trim())
  const companyOk = Boolean(lead.company_name?.trim())
  return emailOk && nameOk && companyOk
}

export function countRowsMeetingRequirements(
  parsed: ParsedLeadCsv,
  mapping: LeadCsvColumnMapping
): number {
  return parsed.rows.filter(row =>
    rowMeetsRequiredLeadFields(buildLeadFromCsvRow(row, parsed.headers, mapping))
  ).length
}

export type LeadCsvValidationResult =
  | {
      ok: true
      mapping: LeadCsvColumnMapping
      validRowCount: number
      totalRows: number
    }
  | { ok: false; error: string }

/**
 * Validates header mapping and that at least one data row has Email + Name + Company filled.
 */
export function validateParsedLeadCsv(parsed: ParsedLeadCsv): LeadCsvValidationResult {
  if (parsed.headers.length === 0 || parsed.rows.length === 0) {
    return { ok: false, error: 'CSV file is empty or has no data rows.' }
  }

  const mapping = getLeadCsvColumnMapping(parsed.headers)
  const missingHeaders = getMissingRequiredCsvFields(mapping)
  if (missingHeaders.length > 0) {
    return { ok: false, error: formatMissingRequiredHeadersMessage(missingHeaders) }
  }

  const validRowCount = countRowsMeetingRequirements(parsed, mapping)
  if (validRowCount === 0) {
    return {
      ok: false,
      error:
        'Missing required fields in your data: no row has email, name, and company filled in. Fix the file and upload again.',
    }
  }

  return { ok: true, mapping, validRowCount, totalRows: parsed.rows.length }
}

export function leadsFromParsedCsv(
  parsed: ParsedLeadCsv,
  mapping: LeadCsvColumnMapping
): LeadCreate[] {
  return parsed.rows
    .map(row => {
      const lead = buildLeadFromCsvRow(row, parsed.headers, mapping)
      if (!rowMeetsRequiredLeadFields(lead)) return null
      return lead
    })
    .filter((l): l is LeadCreate => l != null)
}
