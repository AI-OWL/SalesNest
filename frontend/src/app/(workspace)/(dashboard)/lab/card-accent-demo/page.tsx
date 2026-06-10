'use client';

import Link from 'next/link';
import { Settings } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge-2';
import { Button } from '@/components/ui/button-1';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardHeading,
  CardTitle,
  CardToolbar,
} from '@/components/ui/card-accent';

const users = [
  {
    id: '1',
    name: 'Kathryn Campbell',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=128&h=128&fit=crop&q=80',
    status: 'active',
    email: 'kathryn@example.com',
  },
  {
    id: '2',
    name: 'Robert Smith',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=128&h=128&fit=crop&q=80',
    status: 'inactive',
    email: 'robert@example.com',
  },
  {
    id: '3',
    name: 'Sophia Johnson',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=128&h=128&fit=crop&q=80',
    status: 'active',
    email: 'sophia@example.com',
  },
] as const;

export default function CardAccentDemoPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-8">
      <Card className="w-full max-w-[400px]" variant="accent">
        <CardHeader>
          <CardHeading>
            <CardTitle>Recent users</CardTitle>
          </CardHeading>
          <CardToolbar>
            <Button type="button" mode="icon" variant="outline" size="sm" aria-label="Settings">
              <Settings className="size-4" />
            </Button>
          </CardToolbar>
        </CardHeader>
        <CardContent className="py-1">
          {users.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between gap-2 border-b border-dashed border-border py-2 last:border-none"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="size-8 shrink-0">
                  <AvatarImage src={user.avatar} alt="" />
                  <AvatarFallback className="text-[10px]">
                    {user.name
                      .split(/\s+/)
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <Link href="#" className="block truncate text-sm font-medium hover:text-primary">
                    {user.name}
                  </Link>
                  <div className="truncate text-sm text-muted-foreground">{user.email}</div>
                </div>
              </div>
              <Badge appearance="light" variant={user.status === 'active' ? 'primary' : 'secondary'} size="sm">
                {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
              </Badge>
            </div>
          ))}
        </CardContent>
        <CardFooter className="justify-center">
          <Button mode="link" variant="primary" underlined="dashed" asChild>
            <Link href="#">Learn more</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
