export default function TeamsLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <div className="h-8 w-48 animate-pulse rounded-md bg-[color:var(--s3)]" />
      <div className="h-4 w-72 animate-pulse rounded-md bg-[color:var(--s3)]" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-[color:var(--s3)]" />
        ))}
      </div>
    </div>
  );
}
