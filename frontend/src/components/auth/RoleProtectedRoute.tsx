"use client";

/**
 * Role-Based Protected Route Component
 * 
 * Wraps routes that require specific user roles.
 * Redirects unauthorized users to appropriate pages.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import type { UserRole } from "@/store/authStore";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

interface RoleProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles: UserRole | UserRole[];
  redirectTo?: string;
  loadingFallback?: React.ReactNode;
}

export function RoleProtectedRoute({
  children,
  allowedRoles,
  redirectTo = "/",
  loadingFallback,
}: RoleProtectedRouteProps) {
  const router = useRouter();
  const { role, loading, initialized } = useAuthStore();
  const allowedRolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  // Check if user has required role
  const hasAccess = role && allowedRolesArray.includes(role);

  useEffect(() => {
    // Wait for auth to initialize
    if (!initialized || loading) {
      return;
    }

    // Redirect if user doesn't have required role
    if (!hasAccess) {
      router.replace(redirectTo);
    }
  }, [initialized, loading, hasAccess, router, redirectTo]);

  // Show loading while checking
  if (!initialized || loading) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary/20 rounded-full animate-spin border-t-primary mx-auto mb-4" />
          <p className="text-lg font-semibold text-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Show access denied if user doesn't have required role
  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center max-w-md mx-auto p-8">
          <ShieldAlert className="w-16 h-16 text-destructive mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-foreground mb-2">Access Denied</h1>
          <p className="text-muted-foreground mb-6">
            You don&apos;t have permission to access this page. This page requires one of the following roles:{" "}
            {allowedRolesArray.join(", ")}.
          </p>
          <Button onClick={() => router.push("/")}>Go to Home</Button>
        </div>
      </div>
    );
  }

  // Render children if user has access
  return <>{children}</>;
}
