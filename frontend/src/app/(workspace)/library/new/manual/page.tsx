import Link from 'next/link'

export default function LibraryNewManualPage() {
  return (
    <div className="p-6" style={{ color: 'var(--t1)' }}>
      <h1 className="text-lg font-semibold">Manual / upload</h1>
      <p className="mt-2 max-w-lg text-sm" style={{ color: 'var(--t2)' }}>
        Upload or build manually — coming soon.
      </p>
      <Link href="/library" className="mt-4 inline-block text-sm font-medium" style={{ color: 'var(--blue)' }}>
        ← Back to library
      </Link>
    </div>
  )
}
