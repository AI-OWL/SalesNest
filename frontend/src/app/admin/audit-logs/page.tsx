"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api/authFetch";
import { Calendar, RefreshCw, ScrollText, Search } from "lucide-react";

type AuditLog = {
  id: string;
  actor_profile_id: string;
  actor_email?: string | null;
  action: string;
  target_profile_id?: string | null;
  target_email?: string | null;
  metadata?: Record<string, any>;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string | null;
};

export default function AdminAuditLogsPage() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<string>("all");
  const [page, setPage] = useState(1);

  const limit = 25;
  const offset = (page - 1) * limit;

  const fetchLogs = async () => {
    setLoading(true);
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (search.trim()) params.set("user_id", search.trim());
    if (action !== "all") params.set("action", action);

    const res = await api.get<{ logs: AuditLog[]; total: number; limit: number; offset: number }>(
      `/api/audit/logs?${params.toString()}`
    );

    if (!res.error && res.data) {
      setLogs((res.data as any).logs ?? []);
      setTotal((res.data as any).total ?? 0);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchLogs();
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, action]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Audit Logs</h1>
          <p className="text-muted-foreground">Read-only record of administrative actions.</p>
        </div>
        <Button onClick={fetchLogs} variant="outline" className="gap-2">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-primary" />
            Activity
          </CardTitle>
          <CardDescription>
            {total.toLocaleString()} events • Page {page} of {totalPages}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by actor UUID or actor email…"
                className="pl-10"
              />
            </div>
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger className="w-full md:w-[240px]">
                <SelectValue placeholder="Action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                <SelectItem value="admin.user.role.update">Role changes</SelectItem>
                <SelectItem value="admin.rbac.matrix.update">RBAC updates</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border">
            <div className="min-w-[1000px]">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-surface-alt text-xs font-semibold text-muted-foreground">
                <div className="col-span-3">When</div>
                <div className="col-span-4">Actor</div>
                <div className="col-span-3">Action</div>
                <div className="col-span-2">Target</div>
              </div>

              {loading ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="grid grid-cols-12 gap-3 items-center">
                      <Skeleton className="col-span-3 h-8" />
                      <Skeleton className="col-span-4 h-8" />
                      <Skeleton className="col-span-3 h-8" />
                      <Skeleton className="col-span-2 h-8" />
                    </div>
                  ))}
                </div>
              ) : logs.length === 0 ? (
                <div className="p-10 text-center">
                  <ScrollText className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <div className="text-lg font-semibold text-foreground">No audit events found</div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Try changing filters or perform an admin action (like updating a user role).
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="grid grid-cols-12 gap-3 px-4 py-3 items-start hover:bg-surface-alt/40 transition-colors"
                    >
                      <div className="col-span-3">
                        <div className="flex items-center gap-2 text-sm text-foreground">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          {log.created_at ? new Date(log.created_at).toLocaleString() : "—"}
                        </div>
                        {log.ip_address && (
                          <div className="text-xs text-muted-foreground mt-1">{log.ip_address}</div>
                        )}
                      </div>
                      <div className="col-span-4">
                        <div className="font-semibold text-foreground truncate">
                          {log.actor_email || "—"}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">{log.actor_profile_id}</div>
                      </div>
                      <div className="col-span-3">
                        <Badge variant="outline">{log.action}</Badge>
                        {log.metadata && Object.keys(log.metadata).length > 0 && (
                          <div className="mt-2 text-xs text-muted-foreground">
                            <pre className="whitespace-pre-wrap break-words">
                              {JSON.stringify(log.metadata, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                      <div className="col-span-2">
                        <div className="text-sm text-foreground truncate">
                          {log.target_email || "—"}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {log.target_profile_id || "—"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">
              Showing {Math.min(offset + 1, total)}-{Math.min(offset + limit, total)} of{" "}
              {total}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

