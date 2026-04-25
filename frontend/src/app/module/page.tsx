'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { AppShell } from '@/components/layout'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Sparkles, Users, ArrowRight } from 'lucide-react'

export default function ModulePage() {
  const searchParams = useSearchParams()
  const initialTab = useMemo(() => {
    const tab = searchParams.get('tab')
    return tab === 'team' ? 'team' : 'dna'
  }, [searchParams])

  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell enterpriseFrame>
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Module</p>
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Program modules</h1>
              <p className="max-w-3xl text-sm text-muted-foreground">
                Manage the two core setup areas in one place. Use tabs below to switch between company context and team operations.
              </p>
            </div>

            <Tabs defaultValue={initialTab} className="w-full">
              <TabsList className="grid w-full max-w-md grid-cols-2 border border-[color:var(--sn-border-md)] bg-[var(--sn-bg-card)]">
                <TabsTrigger value="dna" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                  <Sparkles className="h-4 w-4" />
                  Company DNA
                </TabsTrigger>
                <TabsTrigger value="team" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                  <Users className="h-4 w-4" />
                  Program Team
                </TabsTrigger>
              </TabsList>

              <TabsContent value="dna" className="mt-5">
                <Card className="border-[color:var(--sn-border-md)] bg-[var(--sn-bg-card)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-primary" />
                      Company DNA
                    </CardTitle>
                    <CardDescription>
                      Define your ICP, product narrative, personas, objections, and brand voice so every module reflects your real sales motion.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-xl border border-[color:var(--sn-border)] bg-[var(--sn-bg-elevated)] p-4 text-sm text-muted-foreground">
                      Best for owners: complete this first, then move to Program Team for enrollment and progress tracking.
                    </div>
                    <Button asChild className="gap-2">
                      <Link href="/hatch/admin/company-dna">
                        Open Company DNA
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="team" className="mt-5">
                <Card className="border-[color:var(--sn-border-md)] bg-[var(--sn-bg-card)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-primary" />
                      Program Team
                    </CardTitle>
                    <CardDescription>
                      Track enrollments, monitor learning progress, and review completion status for each teammate in your program.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-xl border border-[color:var(--sn-border)] bg-[var(--sn-bg-elevated)] p-4 text-sm text-muted-foreground">
                      Best for owners: use this after publishing modules to ensure every rep is moving through the intended path.
                    </div>
                    <Button asChild className="gap-2">
                      <Link href="/hatch/admin/team">
                        Open Program Team
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  )
}
