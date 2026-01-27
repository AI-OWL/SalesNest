'use client';

import { Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface InviteMemberRowProps {
  email: string;
  role: 'rep' | 'manager';
  onEmailChange: (email: string) => void;
  onRoleChange: (role: 'rep' | 'manager') => void;
  onRemove: () => void;
  canRemove: boolean;
}

export function InviteMemberRow({
  email,
  role,
  onEmailChange,
  onRoleChange,
  onRemove,
  canRemove,
}: InviteMemberRowProps) {
  return (
    <div className="flex items-center gap-2">
      <Input
        type="email"
        placeholder="colleague@company.com"
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        className="flex-1"
      />
      <Select value={role} onValueChange={(v) => onRoleChange(v as 'rep' | 'manager')}>
        <SelectTrigger className="w-[120px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="rep">Rep</SelectItem>
          <SelectItem value="manager">Manager</SelectItem>
        </SelectContent>
      </Select>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onRemove}
        disabled={!canRemove}
        className="text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}
