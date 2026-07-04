/** Library shell is client-rendered; keep sidebar visible without morph takeover. */
export default function LibraryLoading() {
  return <div className="min-h-[40vh] flex-1 bg-[color:var(--bg)]" aria-hidden />;
}
