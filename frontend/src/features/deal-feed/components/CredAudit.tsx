'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { isStaffRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { recognitionAudit } from '@/features/deal-feed/api';
import { FlockFrame } from '@/features/deal-feed/components/FlockFrame';
import { formatFloorTime } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';

export function CredAudit() {
  const role = useAuthRole();
  const audit = useQuery({
    queryKey: ['flock', 'cred-audit'],
    queryFn: recognitionAudit,
    enabled: role != null && isStaffRole(role),
  });

  return (
    <FlockFrame>
      <Link href="/flock" className="text-sm text-[color:var(--t2)]">
        {flockCopy.back}
      </Link>
      <h1 className="text-sn-xl font-bold text-[color:var(--t1)]">{flockCopy.credAudit}</h1>
      {role && !isStaffRole(role) ? <p>{flockCopy.staffDenied}</p> : null}
      {audit.isLoading ? <p className="text-sm text-[color:var(--t2)]">{flockCopy.loading}</p> : null}
      {audit.isError ? <p className="text-sm">{flockCopy.loadError}</p> : null}
      {audit.data && audit.data.flags.length > 0 ? (
        <p className="text-sm text-[color:var(--t1)]">{flockCopy.favoritism}</p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-[color:var(--t2)]">
            <tr>
              <th className="py-2 pr-3 font-medium">{flockCopy.auditColumns.givenBy}</th>
              <th className="py-2 pr-3 font-medium">{flockCopy.auditColumns.givenTo}</th>
              <th className="py-2 pr-3 font-medium">{flockCopy.auditColumns.reason}</th>
              <th className="py-2 pr-3 font-medium">{flockCopy.auditColumns.cred}</th>
              <th className="py-2 font-medium">{flockCopy.auditColumns.when}</th>
            </tr>
          </thead>
          <tbody>
            {(audit.data?.rows ?? []).map((row) => (
              <tr key={row.id} className="border-t border-[color:var(--line)]">
                <td className="py-2 pr-3">{row.given_by_name}</td>
                <td className="py-2 pr-3">{row.given_to_name}</td>
                <td className="py-2 pr-3">{row.reason_label}</td>
                <td className="py-2 pr-3">{row.cred_points}</td>
                <td className="py-2">{formatFloorTime(row.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </FlockFrame>
  );
}
