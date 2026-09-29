import Link from 'next/link'

export default function LibraryTracksPage() {
  return (
    <div className="p-6" style={{ color: 'var(--t1)' }}>
      <p className="text-sm" style={{ color: 'var(--t3)' }}>
        Learning tracks
      </p>
      <h1 className="mt-1 text-lg font-semibold">Manage tracks</h1>
      <Link href="/library" className="mt-4 inline-block text-sm font-medium" style={{ color: 'var(--blue)' }}>
        ← Back to library
      </Link>
    </div>
  )
}
