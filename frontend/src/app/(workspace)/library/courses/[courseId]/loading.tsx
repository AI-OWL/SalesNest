/** Course detail is client-rendered; avoid full-page morph spinner on fast navigations. */
export default function LibraryCourseDetailLoading() {
  return <div className="min-h-[40vh] flex-1 bg-[color:var(--bg)]" aria-hidden />;
}
