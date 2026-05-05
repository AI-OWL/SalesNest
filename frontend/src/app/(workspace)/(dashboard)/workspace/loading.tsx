export default function WorkspaceLoading() {
  const sk = 'rounded-md bg-[color:var(--s3)] sn-ws-skel';
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="flex shrink-0 items-start justify-between px-7 pb-0 pt-7">
        <div className="min-w-0 space-y-2">
          <div className={`h-3 w-16 ${sk}`} />
          <div className={`h-9 w-64 max-w-full ${sk}`} />
          <div className={`h-3 w-48 max-w-full ${sk}`} />
        </div>
        <div className={`h-9 w-36 shrink-0 rounded-lg ${sk}`} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-[14px] overflow-hidden px-7 pb-7 pt-5">
        <div className="grid grid-cols-1 gap-0 overflow-hidden rounded-[12px] border border-[color:var(--line)] sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="min-h-[120px] bg-[color:var(--s2)] px-5 py-[18px]">
              <div className={`mb-4 h-3 w-20 ${sk}`} />
              <div className={`mb-3 h-8 w-16 ${sk}`} />
              <div className={`h-3 w-32 ${sk}`} />
            </div>
          ))}
        </div>
        <div className={`h-14 w-full max-w-full ${sk}`} />
        <div className={`h-24 w-full rounded-[12px] border border-[color:var(--line)] ${sk}`} />
        <div className="grid h-24 grid-cols-3 gap-0 overflow-hidden rounded-[12px] border border-[color:var(--line)]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="border-[color:var(--line)] bg-[color:var(--s2)] p-4">
              <div className={`h-3 w-24 ${sk}`} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className={`h-40 rounded-[12px] border border-[color:var(--line)] ${sk}`} />
          <div className={`h-40 rounded-[12px] border border-[color:var(--line)] ${sk}`} />
          <div className="flex flex-col gap-3">
            <div className={`h-[88px] rounded-[12px] border border-[color:var(--line)] ${sk}`} />
            <div className={`h-[88px] rounded-[12px] border border-[color:var(--line)] ${sk}`} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className={`h-56 rounded-[12px] border border-[color:var(--line)] ${sk}`} />
          <div className={`h-56 rounded-[12px] border border-[color:var(--line)] ${sk}`} />
        </div>
        <div className={`h-48 w-full rounded-[12px] border border-[color:var(--line)] ${sk}`} />
      </div>
    </div>
  );
}
