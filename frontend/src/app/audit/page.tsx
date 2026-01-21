"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RoleProtectedRoute } from "@/components/auth/RoleProtectedRoute";

export default function AuditRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/audit-logs");
  }, [router]);

  return (
    <ProtectedRoute>
      <RoleProtectedRoute allowedRoles={["admin", "superadmin"]} redirectTo="/">
        <div className="min-h-[60vh] flex items-center justify-center text-muted-foreground">
          Redirecting to Admin Audit Logs…
        </div>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
