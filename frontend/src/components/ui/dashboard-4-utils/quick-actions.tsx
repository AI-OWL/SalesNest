"use client";

import Link from "next/link";
import {
  BookOpen,
  Building2,
  ChevronRight,
  Mic2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";

export type QuickActionItem = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
};

const DEFAULT_ACTIONS: QuickActionItem[] = [
  {
    title: "Invite teammates",
    description: "Add reps to this workspace.",
    href: "/team?tab=invite",
    icon: UserPlus,
  },
  {
    title: "Create a course",
    description: "Publish new-hire training.",
    href: "/library/create?cohort=new_hire&from=analytics",
    icon: BookOpen,
  },
  {
    title: "Training Hub",
    description: "Review AI practice sessions.",
    href: "/analytics?section=training-calls",
    icon: Mic2,
  },
  {
    title: "Company Information",
    description: "Keep DNA ready for coaching.",
    href: "/companydna",
    icon: Building2,
  },
];

export function QuickActions({
  actions = DEFAULT_ACTIONS,
  title = "Quick actions",
  description = "Jump into the workflows managers use most.",
}: {
  actions?: readonly QuickActionItem[];
  title?: string;
  description?: string;
}) {
  return (
    <Card className="gap-0 py-0 md:col-span-2 lg:col-span-2">
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="px-2 pb-2">
        <ItemGroup className="gap-0">
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <Item asChild key={a.title} size="sm">
                <Link href={a.href}>
                  <ItemMedia variant="icon">
                    <Icon className="size-4" aria-hidden />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{a.title}</ItemTitle>
                    <ItemDescription className="line-clamp-1">{a.description}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </ItemActions>
                </Link>
              </Item>
            );
          })}
        </ItemGroup>
      </CardContent>
    </Card>
  );
}
