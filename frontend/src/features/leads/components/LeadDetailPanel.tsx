'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface LeadDetailPanelProps {
  lead: {
    name: string;
    company: string;
    role: string;
  };
  onClose: () => void;
  onStartCall: () => void;
}

export function LeadDetailPanel({ lead, onClose, onStartCall }: LeadDetailPanelProps) {
  return (
    <div className="w-[400px] h-full bg-white border-l border-neutral-200 shadow-xl flex flex-col flex-shrink-0">
      {/* Header */}
      <div className="p-5 border-b border-neutral-200">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-neutral-700 flex items-center justify-center text-white font-semibold">
                {lead.name.charAt(0)}
              </div>
              <div>
                <h2 className="font-bold text-lg text-neutral-900">{lead.name}</h2>
                <p className="text-sm text-neutral-600">{lead.role} at {lead.company}</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="text-neutral-500 hover:text-neutral-900"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          {/* Tabs */}
          <div className="flex gap-6 text-sm">
            <button className="pb-2 border-b-2 border-rose-600 text-rose-600 font-medium">
              Profile
            </button>
            <button className="pb-2 text-neutral-500 hover:text-neutral-900">
              Playbook
            </button>
            <button className="pb-2 text-neutral-500 hover:text-neutral-900">
              Profile
            </button>
          </div>
        </div>

        {/* Content - Summary */}
        <div className="flex-1 overflow-y-auto p-5">
          <div>
            <h3 className="font-semibold text-sm text-neutral-900 mb-3">Summary</h3>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do 
              eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut 
              enim ad minim veniam, quis nostrud exercitation ullamco laboris 
              nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in 
              reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla 
              pariatur. Excepteur sint occaecat cupidatat non proident, sunt in 
              culpa qui officia deserunt mollit anim id est laborum.
            </p>
          </div>
        </div>

        {/* Footer - Start Call Button */}
        <div className="p-5 border-t border-neutral-200">
          <Button
            onClick={onStartCall}
            className="w-full bg-rose-600 hover:bg-rose-700 text-white py-6 text-base font-medium"
          >
            Start Call
          </Button>
        </div>
    </div>
  );
}