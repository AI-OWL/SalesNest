import Link from 'next/link'

export default function LibraryTracksPage() {
  return (
    <div className="p-6" style={{ color: 'var(--t1)' }}>
      <p className="text-sm" style={{ color: 'var(--t3)' }}>
        Learning tracks
      </p>
      <h1 className="mt-1 text-lg font-semibold">Manage tracks</h1>
      <p className="mt-2 max-w-lg text-sm" style={{ color: 'var(--t2)' }}>
        Full track editor is not wired in this build. Use the library home to browse tracks, or return to the module grid.
      </p>
      <Link href="/library" className="mt-4 inline-block text-sm font-medium" style={{ color: 'var(--blue)' }}>
        ← Back to library
      </Link>
    </div>
  )
}
