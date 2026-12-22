let support: boolean | null = null;

export function hasWebGL(): boolean {
  if (typeof window === 'undefined') return true;
  if (support !== null) return support;
  try {
    const c = document.createElement('canvas');
    support = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    support = false;
  }
  return support;
}
