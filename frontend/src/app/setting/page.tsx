'use client';

// Redirect legacy /setting URL to /settings
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export default function LegacySettingRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/settings'); }, [router]);
  return (
    <div className="flex items-center justify-center h-screen bg-background">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );
}
