'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

const CRM_PLATFORMS = [
  { id: 'salesforce', name: 'Salesforce', icon: '/crm-icons/salesforce.svg' },
  { id: 'hubspot', name: 'HubSpot', icon: '/crm-icons/hubspot.svg' },
  { id: 'zoho', name: 'Zoho CRM', icon: '/crm-icons/zoho.svg' },
  { id: 'pipedrive', name: 'Pipedrive', icon: '/crm-icons/pipedrive.svg' },
  { id: 'dynamics', name: 'Dynamics 365', icon: '/crm-icons/dynamics.svg' },
  { id: 'freshsales', name: 'Freshsales', icon: '/crm-icons/freshsales.svg' },
  { id: 'close', name: 'Close', icon: '/crm-icons/close.svg' },
  { id: 'other', name: 'Other CRM', icon: null },
];

interface CrmPlatformSelectorProps {
  selected: string | null;
  onSelect: (platform: string) => void;
}

export function CrmPlatformSelector({ selected, onSelect }: CrmPlatformSelectorProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {CRM_PLATFORMS.map((platform) => {
        const isSelected = selected === platform.id;

        return (
          <button
            key={platform.id}
            type="button"
            onClick={() => onSelect(platform.id)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-2 p-4 rounded-xl border-2 transition-all',
              'hover:border-primary/50 hover:bg-primary/5',
              isSelected
                ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                : 'border-border bg-card'
            )}
          >
            {isSelected && (
              <div className="absolute top-2 right-2">
                <Check className="h-4 w-4 text-primary" />
              </div>
            )}

            <div className="h-10 w-10 flex items-center justify-center">
              {platform.icon ? (
                <Image
                  src={platform.icon}
                  alt={platform.name}
                  width={32}
                  height={32}
                  className="h-8 w-8 object-contain"
                  unoptimized
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.style.visibility = 'hidden';
                    target.nextElementSibling?.classList.remove('hidden');
                  }}
                />
              ) : null}
              <div
                className={cn(
                  'h-10 w-10 rounded-lg bg-muted flex items-center justify-center text-sm font-semibold text-muted-foreground',
                  platform.icon ? 'hidden' : ''
                )}
              >
                {platform.name.slice(0, 2).toUpperCase()}
              </div>
            </div>

            <span className="text-center text-xs font-medium text-black dark:text-foreground">
              {platform.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
