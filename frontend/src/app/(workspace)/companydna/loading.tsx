/**
 * Route-level skeleton for Company DNA — mirrors dashboard card heights to limit layout shift.
 */
export default function CompanyDnaLoading() {
  return (
    <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased">
      <div className="mx-auto w-full max-w-[1400px] px-6 pb-8 pt-6 sm:px-8 sm:pt-8">
        <div className="rounded-2xl border border-[color:var(--line2)] bg-[#0B0C0E] p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-4 border-b border-[color:var(--line)] pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="h-3 w-24 animate-pulse rounded bg-[color:var(--s3)]" />
              <div className="h-7 w-40 animate-pulse rounded bg-[color:var(--s3)]" />
            </div>
            <div className="hidden h-11 flex-1 animate-pulse rounded-xl bg-[color:var(--s3)] md:block md:max-w-[360px]" />
          </div>
          <div className="h-[min(320px,50vh)] animate-pulse rounded-xl bg-[color:var(--s2)]" />
          <div className="mt-5 h-[140px] animate-pulse rounded-xl bg-[color:var(--s2)]" />
        </div>
        <div className="mt-8 h-36 animate-pulse rounded-2xl bg-[color:var(--s2)]" />
      </div>
    </div>
  )
}
