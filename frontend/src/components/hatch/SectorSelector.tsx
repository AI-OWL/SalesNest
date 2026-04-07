'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const SECTORS: { id: string; label: string; icon: string }[] = [
  { id: 'real_estate', label: 'Real Estate', icon: '🏠' },
  { id: 'saas_b2b', label: 'B2B SaaS', icon: '💻' },
  { id: 'financial_services', label: 'Financial Services', icon: '💰' },
  { id: 'healthcare', label: 'Healthcare', icon: '🏥' },
  { id: 'insurance', label: 'Insurance', icon: '🛡️' },
  { id: 'recruitment_staffing', label: 'Recruitment & Staffing', icon: '👥' },
  { id: 'logistics_supply_chain', label: 'Logistics', icon: '🚚' },
  { id: 'manufacturing', label: 'Manufacturing', icon: '🏭' },
  { id: 'retail_ecommerce', label: 'Retail & E-Commerce', icon: '🛍️' },
  { id: 'education_edtech', label: 'Education / EdTech', icon: '🎓' },
  { id: 'legal_services', label: 'Legal Services', icon: '⚖️' },
  { id: 'marketing_agencies', label: 'Marketing & Agencies', icon: '📣' },
  { id: 'construction', label: 'Construction', icon: '🏗️' },
  { id: 'automotive', label: 'Automotive', icon: '🚗' },
  { id: 'hospitality_travel', label: 'Hospitality & Travel', icon: '✈️' },
  { id: 'telecommunications', label: 'Telecommunications', icon: '📡' },
  { id: 'other', label: 'Other / Custom', icon: '⚙️' },
];

export function SectorSelector({
  value,
  onChange,
  idPrefix = 'sector',
}: {
  value: string;
  onChange: (v: string) => void;
  idPrefix?: string;
}) {
  const isOther = value === 'other' || value.startsWith('other:');
  const [otherText, setOtherText] = useState(() =>
    value.startsWith('other:') ? value.slice(6) : '',
  );

  useEffect(() => {
    if (value.startsWith('other:')) {
      setOtherText(value.slice(6));
    } else if (value !== 'other') {
      setOtherText('');
    }
  }, [value]);

  return (
    <div>
      <label className="mb-3 block text-sm font-medium text-foreground">
        What industry are you in?
      </label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SECTORS.map((s) => {
          const selected =
            s.id === 'other'
              ? isOther
              : value === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id === 'other') {
                  onChange(otherText.trim() ? `other:${otherText.trim()}` : 'other');
                } else {
                  onChange(s.id);
                }
              }}
              className={cn(
                'flex items-center gap-2 rounded-xl border p-3 text-left text-sm transition-all',
                selected
                  ? 'border-primary bg-primary/10 font-medium text-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-muted-foreground/40',
              )}
            >
              <span aria-hidden>{s.icon}</span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
      {isOther && (
        <div className="mt-3">
          <label htmlFor={`${idPrefix}-other-detail`} className="sr-only">
            Describe your industry
          </label>
          <input
            id={`${idPrefix}-other-detail`}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm"
            placeholder="e.g. PropTech, ClimateTech, MedDevice sales…"
            value={otherText}
            onChange={(e) => {
              const t = e.target.value;
              setOtherText(t);
              onChange(t.trim() ? `other:${t.trim()}` : 'other');
            }}
          />
        </div>
      )}
    </div>
  );
}
