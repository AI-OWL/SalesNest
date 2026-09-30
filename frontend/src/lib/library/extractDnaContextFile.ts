import Papa from 'papaparse'

const MAX_BYTES = 15 * 1024 * 1024

export type ExtractResult = { text: string } | { error: string }

function extOf(name: string): string {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ''
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise
  const parts: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const line = content.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .join(' ')
    parts.push(line)
  }
  return parts.join('\n\n').trim()
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth')
  const ab = await file.arrayBuffer()
  const { value } = await mammoth.extractRawText({ arrayBuffer: ab })
  return value.trim()
}

async function extractXlsx(file: File): Promise<string> {
  const XLSX = await import('xlsx')
  const ab = await file.arrayBuffer()
  const wb = XLSX.read(ab, { type: 'array' })
  const parts: string[] = []
  for (const sn of wb.SheetNames) {
    const sh = wb.Sheets[sn]
    if (!sh) continue
    const csv = XLSX.utils.sheet_to_csv(sh)
    if (csv.trim()) parts.push(`Sheet: ${sn}\n${csv.trim()}`)
  }
  return parts.join('\n\n').trim()
}

function extractCsvText(text: string): string {
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true })
  const rows = parsed.data ?? []
  return rows.map((r) => r.join('\t')).join('\n').trim()
}

/**
 * Pull plain text from user uploads for DNA module “additional context”.
 * Runs in the browser; does not persist files to Company Information.
 */
export async function extractTextFromContextFile(file: File): Promise<ExtractResult> {
  if (file.size > MAX_BYTES) {
    return { error: 'This file is too large (max 15 MB).' }
  }

  const ext = extOf(file.name)

  try {
    if (ext === 'txt' || ext === 'md' || ext === 'text') {
      const text = await file.text()
      return { text: text.trim() || '(empty document)' }
    }

    if (ext === 'csv') {
      const text = await file.text()
      const t = extractCsvText(text)
      return { text: t || '(could not parse CSV)' }
    }

    if (ext === 'pdf') {
      const text = await extractPdf(file)
      return text.length ? { text } : { error: 'No readable text found in this PDF.' }
    }

    if (ext === 'docx') {
      const text = await extractDocx(file)
      return text.length ? { text } : { error: 'No readable text found in this Word file.' }
    }

    if (ext === 'xlsx' || ext === 'xls') {
      const text = await extractXlsx(file)
      return text.length ? { text } : { error: 'No readable cells found in this spreadsheet.' }
    }

    if (ext === 'doc') {
      return { error: 'Older .doc files are not supported. Save as .docx or PDF and try again.' }
    }

    return { error: 'Supported: PDF, Word (.docx), Excel (.xlsx, .xls), CSV, TXT, Markdown.' }
  } catch {
    return { error: 'Could not read this file. Try PDF, DOCX, or plain text.' }
  }
}

export const DNA_CONTEXT_ACCEPT =
  '.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export const DNA_CONTEXT_MAX_FILES = 5
export const DNA_CONTEXT_JOIN_CAP = 48_000

export function buildDnaExtraContextBundle(
  notes: string,
  items: readonly { name: string; text: string }[],
): string {
  const parts: string[] = []
  const n = notes.trim()
  if (n) parts.push(`[Your notes]\n${n}`)
  for (const it of items) {
    const t = it.text.trim()
    if (t) parts.push(`[File: ${it.name}]\n${t}`)
  }
  let out = parts.join('\n\n').trim()
  if (out.length > DNA_CONTEXT_JOIN_CAP) {
    out = `${out.slice(0, DNA_CONTEXT_JOIN_CAP)}\n\n…(truncated for generation)`
  }
  return out
}
