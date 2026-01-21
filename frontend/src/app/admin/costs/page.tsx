"use client";

import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { DollarSign, ArrowRight } from "lucide-react";

export default function AdminCostsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Costs</h1>
          <p className="text-muted-foreground">
            Monitor operational spend and usage. Visible to Admin/SuperAdmin only.
          </p>
        </div>
        <Link href="/admin">
          <Button variant="outline" className="gap-2">
            Back to Overview <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <Alert>
        <div className="text-sm text-foreground">
          <span className="font-semibold">Coming next:</span> wiring real cost data (e.g. model usage, storage, CRM sync)
          into this dashboard. The UI is production-ready and role-protected; data sources can be connected incrementally.
        </div>
      </Alert>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-primary" />
              Monthly Spend
            </CardTitle>
            <CardDescription>All billable services</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-4xl font-bold text-gradient-primary">—</div>
              <Badge variant="secondary">placeholder</Badge>
            </div>
            <div className="text-sm text-muted-foreground mt-2">
              Connect billing sources to show real spend trends.
            </div>
          </CardContent>
        </Card>

        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-success" />
              AI Usage
            </CardTitle>
            <CardDescription>Token / model usage</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-4xl font-bold text-gradient-primary">—</div>
              <Badge variant="secondary">placeholder</Badge>
            </div>
            <div className="text-sm text-muted-foreground mt-2">
              Add per-model breakdown + cost attribution by feature.
            </div>
          </CardContent>
        </Card>

        <Card variant="interactive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-warning" />
              Storage & Media
            </CardTitle>
            <CardDescription>Audio + artifacts</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-4xl font-bold text-gradient-primary">—</div>
              <Badge variant="secondary">placeholder</Badge>
            </div>
            <div className="text-sm text-muted-foreground mt-2">
              Track storage growth and retention policy impact.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

