"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/authFetch";
import { Users, ShieldCheck, ScrollText, ArrowRight, BarChart3, DollarSign } from "lucide-react";
import { useAuthStore } from "@/store/authStore";

export default function AdminOverviewPage() {
  const { role } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [userTotal, setUserTotal] = useState<number>(0);
  const [auditStats, setAuditStats] = useState<any>(null);

  const canManageRBAC = role === "superadmin";

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      const [usersRes, auditRes] = await Promise.all([
        api.get<{ total: number }>("/api/admin/users?limit=1&offset=0"),
        api.get("/api/audit/stats"),
      ]);

      if (cancelled) return;
      if (!usersRes.error && usersRes.data) setUserTotal((usersRes.data as any).total ?? 0);
      if (!auditRes.error) setAuditStats(auditRes.data);
      setLoading(false);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Manage users, roles, and review administrative activity.
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <Link href="/admin/users">
            <Button variant="gradient" className="gap-2">
              <Users className="h-4 w-4" />
              Manage Users
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Users
            </CardTitle>
            <CardDescription>Total users in the system</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-10 w-24" />
            ) : (
              <div className="text-4xl font-bold text-gradient-primary">{userTotal}</div>
            )}
          </CardContent>
        </Card>

        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-success" />
              Costs
            </CardTitle>
            <CardDescription>Operational spend & usage</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-10 w-32" />
            ) : (
              <div className="space-y-2">
                <div className="text-lg font-semibold text-foreground">Overview</div>
                <div className="text-sm text-muted-foreground">
                  Track AI, storage and integrations spend.
                </div>
                <Link href="/admin/costs">
                  <Button variant="outline" size="sm" className="mt-2">
                    Open Costs
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-success" />
              RBAC
            </CardTitle>
            <CardDescription>Roles & permissions configuration</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-10 w-40" />
            ) : (
              <div className="space-y-2">
                <div className="text-lg font-semibold text-foreground">
                  {canManageRBAC ? "Full Access" : "View Only"}
                </div>
                <div className="text-sm text-muted-foreground">
                  {canManageRBAC
                    ? "You can edit role permissions."
                    : "SuperAdmins can edit role permissions."}
                </div>
                <Link href="/admin/roles">
                  <Button variant="outline" size="sm" className="mt-2">
                    Open RBAC Matrix
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScrollText className="h-5 w-5 text-warning" />
              Audit Logs
            </CardTitle>
            <CardDescription>Recent admin activity</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-10 w-40" />
            ) : (
              <div className="space-y-2">
                <div className="text-lg font-semibold text-foreground">
                  {(auditStats?.total_logs ?? 0).toLocaleString()} events
                </div>
                <div className="text-sm text-muted-foreground">
                  {(auditStats?.logs_today ?? 0).toLocaleString()} today
                </div>
                <Link href="/admin/audit-logs">
                  <Button variant="outline" size="sm" className="mt-2">
                    View Audit Logs
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            Admin Quick Actions
          </CardTitle>
          <CardDescription>Common workflows for platform admins</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Link href="/admin/users">
            <Button variant="outline" className="w-full justify-between">
              User Management <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/admin/costs">
            <Button variant="outline" className="w-full justify-between">
              Costs <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/admin/roles">
            <Button variant="outline" className="w-full justify-between">
              Roles & Permissions <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/admin/audit-logs">
            <Button variant="outline" className="w-full justify-between">
              Audit Logs <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

