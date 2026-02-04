'use client';

import { X } from 'lucide-react';
import { useState } from 'react';

interface LeadProfileModalProps {
  isOpen: boolean;
  leadName: string;
  leadRole: string;
  leadCompany: string;
  onClose: () => void;
}

export function LeadProfileModal({ 
  isOpen, 
  leadName,
  leadRole,
  leadCompany,
  onClose 
}: LeadProfileModalProps) {
  const [activeTab, setActiveTab] = useState<'profile' | 'playbook'>('profile');

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
        {/* Modal */}
        <div
          className="bg-white rounded-2xl shadow-xl w-[700px] max-w-[90vw] max-h-[80vh] overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-6 border-b border-neutral-200">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-neutral-700 flex items-center justify-center text-white font-semibold text-lg">
                  {leadName.charAt(0)}
                </div>
                <div>
                  <h2 className="font-bold text-xl text-neutral-900">{leadName}</h2>
                  <p className="text-sm text-neutral-600">{leadRole} at {leadCompany}</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-neutral-400 hover:text-neutral-900"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-6 text-sm">
              <button
                onClick={() => setActiveTab('profile')}
                className={`pb-2 border-b-2 font-medium transition-colors ${
                  activeTab === 'profile'
                    ? 'border-crm-accent text-crm-accent'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Profile
              </button>
              <button
                onClick={() => setActiveTab('playbook')}
                className={`pb-2 border-b-2 font-medium transition-colors ${
                  activeTab === 'playbook'
                    ? 'border-crm-accent text-crm-accent'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Playbook
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'profile' && (
              <div>
                <h3 className="font-semibold text-lg text-neutral-900 mb-3">Summary</h3>
                <p className="text-sm text-neutral-700 leading-relaxed">
                  Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor 
                  incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud 
                  exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute 
                  irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla 
                  pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia 
                  deserunt mollit anim id est laborum.
                </p>

                {/* You can add more profile sections here */}
                <div className="mt-6">
                  <h3 className="font-semibold text-base text-neutral-900 mb-2">Key Information</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="text-neutral-500 w-32">Company:</span>
                      <span className="text-neutral-900 font-medium">{leadCompany}</span>
                    </div>
                    <div className="flex">
                      <span className="text-neutral-500 w-32">Role:</span>
                      <span className="text-neutral-900 font-medium">{leadRole}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'playbook' && (
              <div>
                <h3 className="font-semibold text-lg text-neutral-900 mb-3">Playbook</h3>
                <div className="space-y-4">
                  <div>
                    <h4 className="font-medium text-sm text-neutral-900 mb-2">Opening Strategy</h4>
                    <p className="text-sm text-neutral-700">
                      Start with a warm greeting and establish rapport. Reference their recent company 
                      achievements to show you've done your research.
                    </p>
                  </div>
                  
                  <div>
                    <h4 className="font-medium text-sm text-neutral-900 mb-2">Key Talking Points</h4>
                    <ul className="text-sm text-neutral-700 space-y-1">
                      <li>• Focus on ROI and cost savings</li>
                      <li>• Highlight integration capabilities</li>
                      <li>• Emphasize customer success stories</li>
                    </ul>
                  </div>

                  <div>
                    <h4 className="font-medium text-sm text-neutral-900 mb-2">Common Objections</h4>
                    <p className="text-sm text-neutral-700">
                      Be prepared to address concerns about pricing, implementation timeline, and 
                      technical requirements.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}