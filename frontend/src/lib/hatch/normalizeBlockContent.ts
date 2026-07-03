/** Parse block `content` from API (object or JSON string) for adapters and editors. */
export function normalizeBlockContent(content: unknown): Record<string, unknown> | string | null {
  if (content == null) return null
  if (typeof content === 'string') {
    const trimmed = content.trim()
    if (!trimmed) return null
    try {
      const parsed = JSON.parse(trimmed) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return trimmed
    }
    return null
  }
  if (typeof content === 'object' && !Array.isArray(content)) {
    return content as Record<string, unknown>
  }
  return null
}

export function blockContentRecord(content: unknown): Record<string, unknown> {
  const normalized = normalizeBlockContent(content)
  if (normalized && typeof normalized === 'object') return normalized
  return {}
}

function contentPayloadSize(content: unknown): number {
  if (content == null) return 0
  if (typeof content === 'string') return content.trim().length
  try {
    return JSON.stringify(content).length
  } catch {
    return 0
  }
}

/** Score module copy by how much block payload data it carries (not just block count). */
export function moduleEditorContentScore(
  mod: { content_blocks?: Array<{ content?: unknown }> } | null | undefined,
): number {
  if (!mod?.content_blocks?.length) return 0
  let score = mod.content_blocks.length
  for (const block of mod.content_blocks) {
    score += contentPayloadSize(block.content)
  }
  return score
}
