'use client';

import * as React from 'react';
import { X, Mic } from 'lucide-react';
import {
  Dialog,
  DialogContent,
} from '@/components/ui/dialog';

interface StartCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  leadName?: string;
  onStartCall: (config: { difficulty: string; persona: string; playbook: boolean }) => void;
}

export function StartCallModal({ isOpen, onClose, leadName = 'John Doe', onStartCall }: StartCallModalProps) {
  const [isListening, setIsListening] = React.useState(false);
  const [playbookEnabled, setPlaybookEnabled] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('profile');

  const handleMicClick = () => {
    if (!isListening) {
      setIsListening(true);
      onStartCall({
        difficulty: 'medium',
        persona: 'vp-sales',
        playbook: playbookEnabled,
      });
    } else {
      setIsListening(false);
      onClose();
    }
  };

  return (
    <>
      {/* Main Recording Modal */}
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-md p-0 gap-0 bg-white">
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none z-50"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </button>

          {/* Content */}
          <div className="p-8 space-y-6">
            
            {/* Header with user info */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-slate-300 flex items-center justify-center">
                <span className="text-xl">👤</span>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-slate-900">{leadName}</h3>
                <p className="text-sm text-slate-600">VP of Sales at Acme Corporation</p>
              </div>
            </div>

            {isListening ? (
              <>
                {/* Listening State */}
                <div className="text-center space-y-6">
                  <p className="text-sm text-slate-600">Listening...</p>
                  
                  {/* Audio Waveform Animation */}
                  <div className="flex items-center justify-center gap-1 h-20">
                    {[...Array(40)].map((_, i) => (
                      <div
                        key={i}
                        className="w-1 bg-gradient-to-t from-rose-400 to-rose-600 rounded-full animate-pulse"
                        style={{
                          height: `${Math.random() * 60 + 20}px`,
                          animationDelay: `${i * 0.05}s`,
                          animationDuration: `${0.8 + Math.random() * 0.4}s`,
                        }}
                      />
                    ))}
                  </div>

                  {/* Mic Button - Active State */}
                  <button
                    onClick={handleMicClick}
                    className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center shadow-lg animate-pulse"
                  >
                    <Mic className="w-7 h-7 text-white" />
                  </button>

                  <p className="text-sm text-slate-600">Click to end recording</p>
                </div>
              </>
            ) : (
              <>
                {/* Ready to Practice State */}
                <div className="text-center space-y-3">
                  <h3 className="text-lg font-bold text-slate-900">Ready to practice?</h3>
                  <p className="text-sm text-slate-600">
                    You'll have a conversation with {leadName}. Use your microphone to respond to their questions and objections.
                  </p>
                </div>

                {/* AI Coaching Tips */}
                <div className="bg-rose-50 rounded-lg p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <input 
                      type="checkbox" 
                      id="coaching-tips"
                      className="mt-1 rounded border-slate-300" 
                      defaultChecked
                    />
                    <label htmlFor="coaching-tips" className="flex-1">
                      <span className="font-semibold text-slate-900 block mb-2">AI Coaching Tips</span>
                      <ul className="space-y-1 text-sm text-slate-700">
                        <li>• Speak clearly and confidently</li>
                        <li>• Address objections directly</li>
                        <li>• Focus on value proposition</li>
                      </ul>
                    </label>
                  </div>
                </div>

                {/* Microphone button */}
                <div className="flex flex-col items-center gap-3">
                  <button
                    onClick={handleMicClick}
                    className="w-20 h-20 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 flex items-center justify-center shadow-lg transition-all hover:scale-105"
                  >
                    <Mic className="w-8 h-8 text-white" />
                  </button>
                  <p className="text-sm text-slate-600">Click to end recording</p>
                </div>
              </>
            )}

            {/* Playbook toggle */}
            <div className="flex items-center justify-center gap-3 pt-4 border-t border-slate-200">
              <span className="text-sm font-medium text-slate-700">PLAYBOOK</span>
              <button
                onClick={() => setPlaybookEnabled(!playbookEnabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  playbookEnabled ? 'bg-rose-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    playbookEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

          </div>
        </DialogContent>
      </Dialog>

      {/* Playbook Panel - Only shows when listening AND playbook enabled */}
      {playbookEnabled && isListening && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[95%] max-w-5xl bg-white rounded-lg shadow-2xl border border-slate-200" style={{ zIndex: 9999 }}>
          <div className="p-4">
            <div className="flex items-start gap-4">
              
              {/* Left: Avatar and Name - Compact */}
              <div className="flex items-center gap-2 min-w-[180px]">
                <div className="w-10 h-10 rounded-full bg-slate-300 flex items-center justify-center shrink-0">
                  <span className="text-lg">👤</span>
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">{leadName}</h3>
                  <p className="text-xs text-slate-600">VP of Sales</p>
                </div>
              </div>

              {/* Middle: Tabs - Horizontal */}
              <div className="flex gap-1 items-center border-l border-slate-200 pl-4">
                <button
                  onClick={() => setActiveTab('profile')}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    activeTab === 'profile'
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Profile
                </button>
                <button
                  onClick={() => setActiveTab('playbook')}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    activeTab === 'playbook'
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Playbook
                </button>
                <button
                  onClick={() => setActiveTab('notes')}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    activeTab === 'notes'
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Notes
                </button>
              </div>

              {/* Right: Content - Single Line */}
              <div className="flex-1 border-l border-slate-200 pl-4">
                {activeTab === 'profile' && (
                  <div>
                    <p className="text-xs font-semibold text-slate-900 mb-1">Summary</p>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      Lorem ipsum dolor sit amet, consectetur adipiscing elit. Key contact for enterprise sales, decision maker with 10+ years experience.
                    </p>
                  </div>
                )}

                {activeTab === 'playbook' && (
                  <div>
                    <p className="text-xs font-semibold text-slate-900 mb-1">Key Points</p>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      Focus on ROI and efficiency gains. Address objections directly. Emphasize value proposition over features.
                    </p>
                  </div>
                )}

                {activeTab === 'notes' && (
                  <div>
                    <p className="text-xs font-semibold text-slate-900 mb-1">Quick Notes</p>
                    <input
                      type="text"
                      className="w-full text-xs p-1.5 border border-slate-300 rounded"
                      placeholder="Add notes..."
                    />
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}
    </>
  );
}