"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { api } from "@/lib/api/authFetch";
import { RefreshCw, Search, UserPlus, Users } from "lucide-react";
import type { UserRole } from "@/store/authStore";
import { useAuthStore } from "@/store/authStore";

type AdminUser = {
  id: string;
  email?: string | null;
  full_name?: string | null;
  role: UserRole;
  status: string;
  onboarding_completed?: boolean;
};

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: "superadmin", label: "SuperAdmin" },
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "salesrep", label: "SalesRep" },
];

function roleBadgeVariant(role: UserRole) {
  if (role === "superadmin") return "gold";
  if (role === "admin") return "default";
  if (role === "manager") return "secondary";
  return "outline";
}

export default function AdminUsersPage() {
  const { role: myRole } = useAuthStore();
  const canSetSuperadmin = myRole === "superadmin";
  const canCreateAdmin = myRole === "superadmin";

  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createName, setCreateName] = useState("");
  const [createRole, setCreateRole] = useState<UserRole>("salesrep");
  const [createInvite, setCreateInvite] = useState(true);
  const [createPassword, setCreatePassword] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const limit = 25;
  const offset = (page - 1) * limit;

  const fetchUsers = async () => {
    setLoading(true);
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (search.trim()) params.set("search", search.trim());

    const res = await api.get<{
      users: AdminUser[];
      total: number;
      limit: number;
      offset: number;
    }>(`/api/admin/users?${params.toString()}`);

    if (!res.error && res.data) {
      setUsers((res.data as any).users ?? []);
      setTotal((res.data as any).total ?? 0);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchUsers();
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const updateRole = async (userId: string, newRole: UserRole) => {
    setSavingUserId(userId);
    const res = await api.patch<AdminUser>(`/api/admin/users/${userId}/role`, {
      role: newRole,
    });

    if (!res.error && res.data) {
      setUsers((prev) => prev.map((u) => (u.id === userId ? (res.data as any) : u)));
    }
    setSavingUserId(null);
  };

  const createUser = async () => {
    setCreateError(null);
    const email = createEmail.trim().toLowerCase();
    if (!email) {
      setCreateError("Email is required");
      return;
    }
    if (!createInvite && createPassword.trim().length < 8) {
      setCreateError("Password must be at least 8 characters (or use Invite mode).");
      return;
    }

    setCreating(true);
    const res = await api.post<AdminUser>("/api/admin/users", {
      email,
      full_name: createName.trim() || null,
      role: createRole,
      invite: createInvite,
      password: createInvite ? null : createPassword.trim(),
    });

    if (res.error) {
      setCreateError(res.error);
      setCreating(false);
      return;
    }

    setCreateOpen(false);
    setCreateEmail("");
    setCreateName("");
    setCreateRole("salesrep");
    setCreateInvite(true);
    setCreatePassword("");
    setCreating(false);
    await fetchUsers();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">User Management</h1>
          <p className="text-muted-foreground">
            View users and update roles. All changes are server-validated and audited.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button variant="gradient" className="gap-2">
                <UserPlus className="h-4 w-4" />
                Add User
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create / Invite User</DialogTitle>
                <DialogDescription>
                  Creates a new user in Supabase Auth and assigns a role in `profiles`.
                </DialogDescription>
              </DialogHeader>

              {createError && (
                <Alert variant="destructive">
                  <div className="text-sm">{createError}</div>
                </Alert>
              )}

              <div className="grid gap-3">
                <div className="grid gap-1">
                  <div className="text-xs font-semibold text-muted-foreground">Email</div>
                  <Input
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    placeholder="user@company.com"
                  />
                </div>
                <div className="grid gap-1">
                  <div className="text-xs font-semibold text-muted-foreground">Full name (optional)</div>
                  <Input
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="Jane Doe"
                  />
                </div>
                <div className="grid gap-1">
                  <div className="text-xs font-semibold text-muted-foreground">Role</div>
                  <Select
                    value={createRole}
                    onValueChange={(v) => setCreateRole(v as UserRole)}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLE_OPTIONS.filter((r) =>
                        r.value === "admin" || r.value === "superadmin" ? canCreateAdmin : true
                      ).map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-muted-foreground">Delivery</div>
                    <Badge variant={createInvite ? "secondary" : "outline"}>
                      {createInvite ? "Invite email" : "Create with password"}
                    </Badge>
                  </div>
                  <Select
                    value={createInvite ? "invite" : "password"}
                    onValueChange={(v) => setCreateInvite(v === "invite")}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="invite">Invite email (recommended)</SelectItem>
                      <SelectItem value="password">Create with password</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {!createInvite && (
                  <div className="grid gap-1">
                    <div className="text-xs font-semibold text-muted-foreground">Temporary password</div>
                    <Input
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      type="password"
                    />
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                  Cancel
                </Button>
                <Button variant="gradient" onClick={createUser} disabled={creating}>
                  {creating ? "Creating..." : "Create"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button onClick={fetchUsers} variant="outline" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Users
          </CardTitle>
          <CardDescription>
            {total.toLocaleString()} users • Page {page} of {totalPages}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email..."
                className="pl-10"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border">
            <div className="min-w-[900px]">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-surface-alt text-xs font-semibold text-muted-foreground">
                <div className="col-span-4">Name</div>
                <div className="col-span-4">Email</div>
                <div className="col-span-2">Role</div>
                <div className="col-span-2">Status</div>
              </div>

              {loading ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="grid grid-cols-12 gap-3 items-center">
                      <Skeleton className="col-span-4 h-8" />
                      <Skeleton className="col-span-4 h-8" />
                      <Skeleton className="col-span-2 h-8" />
                      <Skeleton className="col-span-2 h-8" />
                    </div>
                  ))}
                </div>
              ) : users.length === 0 ? (
                <div className="p-10 text-center">
                  <Users className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <div className="text-lg font-semibold text-foreground">No users found</div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Try adjusting your search or refresh the list.
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {users.map((u) => {
                    const isSaving = savingUserId === u.id;
                    const roleOptions = ROLE_OPTIONS.filter((opt) =>
                      opt.value === "superadmin" ? canSetSuperadmin : true
                    );

                    return (
                      <div
                        key={u.id}
                        className="grid grid-cols-12 gap-3 px-4 py-3 items-center hover:bg-surface-alt/40 transition-colors"
                      >
                        <div className="col-span-4">
                          <div className="font-semibold text-foreground truncate">
                            {u.full_name || "—"}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">{u.id}</div>
                        </div>
                        <div className="col-span-4 text-sm text-foreground truncate">
                          {u.email || "—"}
                        </div>
                        <div className="col-span-2 flex items-center gap-2">
                          <Badge variant={roleBadgeVariant(u.role) as any}>{u.role}</Badge>
                          <Select
                            value={u.role}
                            onValueChange={(v) => updateRole(u.id, v as UserRole)}
                            disabled={isSaving}
                          >
                            <SelectTrigger className="h-9">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {roleOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-2">
                          <Badge variant={u.status === "active" ? "success" : "secondary"}>
                            {u.status}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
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

