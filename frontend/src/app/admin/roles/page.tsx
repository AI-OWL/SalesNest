"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { api } from "@/lib/api/authFetch";
import { ShieldCheck, Save, RefreshCw } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import type { UserRole } from "@/store/authStore";

type Permission = { key: string; label: string; description: string };
type Assignment = { role: UserRole; permission_keys: string[] };

type MatrixResponse = {
  roles: UserRole[];
  permissions: Permission[];
  assignments: Assignment[];
};

function roleLabel(role: UserRole) {
  if (role === "superadmin") return "SuperAdmin";
  if (role === "admin") return "Admin";
  if (role === "manager") return "Manager";
  return "SalesRep";
}

export default function AdminRolesPage() {
  const { role } = useAuthStore();
  const canEdit = role === "superadmin";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<MatrixResponse | null>(null);

  const byRole = useMemo(() => {
    const map = new Map<UserRole, Set<string>>();
    (data?.assignments ?? []).forEach((a) => map.set(a.role, new Set(a.permission_keys)));
    return map;
  }, [data]);

  const fetchMatrix = async () => {
    setLoading(true);
    const res = await api.get<MatrixResponse>("/api/admin/rbac/matrix");
    if (!res.error && res.data) {
      setData(res.data as any);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchMatrix();
  }, []);

  const toggle = (roleKey: UserRole, permKey: string) => {
    setData((prev) => {
      if (!prev) return prev;
      const nextAssignments = prev.assignments.map((a) => {
        if (a.role !== roleKey) return a;
        const set = new Set(a.permission_keys);
        if (set.has(permKey)) set.delete(permKey);
        else set.add(permKey);
        return { ...a, permission_keys: Array.from(set).sort() };
      });
      return { ...prev, assignments: nextAssignments };
    });
  };

  const save = async () => {
    if (!data) return;
    setSaving(true);
    const res = await api.put<MatrixResponse>("/api/admin/rbac/matrix", {
      assignments: data.assignments,
    });
    if (!res.error && res.data) setData(res.data as any);
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Roles & Permissions</h1>
          <p className="text-muted-foreground">
            Define what each role can access. This config is server-validated and applied consistently.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={fetchMatrix} variant="outline" className="gap-2" disabled={loading}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            onClick={save}
            variant="gradient"
            className="gap-2"
            disabled={!canEdit || saving || loading}
            title={!canEdit ? "Only SuperAdmins can update RBAC" : undefined}
          >
            <Save className="h-4 w-4" />
            Save
          </Button>
        </div>
      </div>

      {!canEdit && (
        <Alert>
          <div className="text-sm text-foreground">
            <span className="font-semibold">View-only:</span> Only <span className="font-semibold">SuperAdmins</span>{" "}
            can edit permissions.
          </div>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            RBAC Matrix
          </CardTitle>
          <CardDescription>Toggle permissions per role</CardDescription>
        </CardHeader>
        <CardContent>
          {loading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <div className="min-w-[900px]">
                <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-surface-alt text-xs font-semibold text-muted-foreground">
                  <div className="col-span-5">Permission</div>
                  <div className="col-span-7 grid grid-cols-4 gap-3">
                    {data.roles.map((r) => (
                      <div key={r} className="text-center">
                        <Badge variant={r === "superadmin" ? "gold" : r === "admin" ? "default" : "secondary"}>
                          {roleLabel(r)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-border">
                  {data.permissions.map((perm) => (
                    <div
                      key={perm.key}
                      className="grid grid-cols-12 gap-3 px-4 py-3 items-center hover:bg-surface-alt/40 transition-colors"
                    >
                      <div className="col-span-5">
                        <div className="font-semibold text-foreground">{perm.label}</div>
                        <div className="text-xs text-muted-foreground">{perm.description}</div>
                        <div className="text-[10px] text-muted-foreground mt-1">{perm.key}</div>
                      </div>

                      <div className="col-span-7 grid grid-cols-4 gap-3">
                        {data.roles.map((r) => {
                          const checked = byRole.get(r)?.has(perm.key) ?? false;
                          return (
                            <div key={`${r}:${perm.key}`} className="flex justify-center">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggle(r, perm.key)}
                                disabled={!canEdit}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

