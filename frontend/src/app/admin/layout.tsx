"use client";

import * as React from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RoleProtectedRoute } from "@/components/auth/RoleProtectedRoute";
import { AdminShell } from "@/components/admin";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute allowedRoles={["admin", "superadmin"]} redirectTo="/">
        <AdminShell>{children}</AdminShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}

