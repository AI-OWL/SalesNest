'use client';

import { useCallback } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { usePathname, useRouter } from 'next/navigation';
import { legacyPath } from '@/features/admin-portal/routes';
import { X } from 'lucide-react';
import { Dialog, DialogPortal, DialogOverlay } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { SettingsMenuPanel } from '@/components/settings/SettingsMenuPanel';
import { SettingsSectionView, useToast, Toast } from '@/app/(shell)/settings/settings-sections';
import { useSettingsModalStore } from '@/store/settingsModalStore';
import { useAuthStore } from '@/store/authStore';
import { isSettingsTabVisibleForRole } from '@/components/settings/settings-menu-config';

export function SettingsModal() {
  const open = useSettingsModalStore((s) => s.open);
  const tab = useSettingsModalStore((s) => s.tab);
  const setTab = useSettingsModalStore((s) => s.setTab);
  const closeModal = useSettingsModalStore((s) => s.closeModal);
  const role = useAuthStore((s) => s.role);
  const pathname = legacyPath(usePathname() ?? '');
  const router = useRouter();
  const { toast, show: showToast } = useToast();

  const effectiveTab = isSettingsTabVisibleForRole(tab, role) ? tab : 'profile';

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        closeModal();
        if (pathname === '/settings') {
          router.replace('/home');
        }
      }
    },
    [closeModal, pathname, router],
  );

  const dismiss = useCallback(() => handleOpenChange(false), [handleOpenChange]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogPortal>
        <DialogOverlay className="z-[100] bg-background/50 backdrop-blur-sm" />
        <DialogPrimitive.Content
          className={cn(
            'fixed left-[50%] top-[50%] z-[101] flex w-[calc(100vw-1.5rem)] max-w-[min(1100px,calc(100vw-1.5rem))] translate-x-[-50%] translate-y-[-50%]',
            'flex-col gap-0 overflow-hidden border border-border bg-background p-0 shadow-2xl duration-200',
            'max-h-[min(92vh,880px)] rounded-2xl',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          )}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogPrimitive.Title className="sr-only">Settings</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Manage your profile, security, team, and other preferences.
          </DialogPrimitive.Description>
          <button
            type="button"
            className="absolute right-3 top-3 z-10 rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close settings"
            onClick={dismiss}
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex min-h-0 flex-1 flex-col pt-2 sm:max-h-[min(92vh,880px)] sm:flex-row">
            <aside className="flex min-h-0 w-full shrink-0 flex-col border-b border-border sm:w-[min(14rem,32vw)] sm:border-b-0 sm:border-r sm:border-border">
              <SettingsMenuPanel
                activeTab={effectiveTab}
                onSelectTab={setTab}
                onClose={dismiss}
                closeOnTabSelect={false}
                onLeave={dismiss}
                className="min-h-0"
              />
            </aside>
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8">
                <SettingsSectionView tab={effectiveTab} showToast={showToast} />
              </div>
            </div>
          </div>
          <Toast toast={toast} />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
