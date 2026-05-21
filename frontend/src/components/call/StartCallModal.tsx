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
        <DialogContent className="max-w-md p-0 gap-0 bg-card">
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute right-4 top-4 z-50 rounded-sm text-muted-foreground opacity-70 ring-offset-background transition-opacity hover:text-foreground hover:opacity-100 focus:outline-none"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </button>

          {/* Content */}
          <div className="p-8 space-y-6">
            
            {/* Header with user info */}
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <span className="text-xl">👤</span>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-foreground">{leadName}</h3>
                <p className="text-sm text-muted-foreground">VP of Sales at Acme Corporation</p>
              </div>
            </div>

            {isListening ? (
              <>
                {/* Listening State */}
                <div className="text-center space-y-6">
                  <p className="text-sm text-muted-foreground">Listening...</p>
                  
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

                  <p className="text-sm text-muted-foreground">Click to end recording</p>
                </div>
              </>
            ) : (
              <>
                {/* Ready to Practice State */}
                <div className="text-center space-y-3">
                  <h3 className="text-lg font-bold text-foreground">Ready to practice?</h3>
                  <p className="text-sm text-muted-foreground">
                    You'll have a conversation with {leadName}. Use your microphone to respond to their questions and objections.
                  </p>
                </div>

                {/* AI Coaching Tips */}
                <div className="space-y-3 rounded-lg border border-border bg-muted/50 p-4">
                  <div className="flex items-start gap-2">
                    <input 
                      type="checkbox" 
                      id="coaching-tips"
                      className="mt-1 rounded border-border" 
                      defaultChecked
                    />
                    <label htmlFor="coaching-tips" className="flex-1">
                      <span className="mb-2 block font-semibold text-foreground">Hatch Coaching Tips</span>
                      <ul className="space-y-1 text-sm text-muted-foreground">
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
                  <p className="text-sm text-muted-foreground">Click to end recording</p>
                </div>
              </>
            )}

            {/* Playbook toggle */}
            <div className="flex items-center justify-center gap-3 border-t border-border pt-4">
              <span className="text-sm font-medium text-foreground">PLAYBOOK</span>
              <button
                onClick={() => setPlaybookEnabled(!playbookEnabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  playbookEnabled ? 'bg-rose-500' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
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
        <div className="fixed bottom-4 left-1/2 z-[9999] w-[95%] max-w-5xl translate-x-[-50%] rounded-lg border border-border bg-card text-foreground shadow-2xl">
          <div className="p-4">
            <div className="flex items-start gap-4">
              
              {/* Left: Avatar and Name - Compact */}
              <div className="flex items-center gap-2 min-w-[180px]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                  <span className="text-lg">👤</span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{leadName}</h3>
                  <p className="text-xs text-muted-foreground">VP of Sales</p>
                </div>
              </div>

              {/* Middle: Tabs - Horizontal */}
              <div className="flex items-center gap-1 border-l border-border pl-4">
                <button
                  onClick={() => setActiveTab('profile')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'profile'
                      ? 'bg-rose-500 text-white'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  Profile
                </button>
                <button
                  onClick={() => setActiveTab('playbook')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'playbook'
                      ? 'bg-rose-500 text-white'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  Playbook
                </button>
                <button
                  onClick={() => setActiveTab('notes')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'notes'
                      ? 'bg-rose-500 text-white'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  Notes
                </button>
              </div>

              {/* Right: Content - Single Line */}
              <div className="flex-1 border-l border-border pl-4">
                {activeTab === 'profile' && (
                  <div>
                    <p className="mb-1 text-xs font-semibold text-foreground">Summary</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      Lorem ipsum dolor sit amet, consectetur adipiscing elit. Key contact for enterprise sales, decision maker with 10+ years experience.
                    </p>
                  </div>
                )}

                {activeTab === 'playbook' && (
                  <div>
                    <p className="mb-1 text-xs font-semibold text-foreground">Key Points</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      Focus on ROI and efficiency gains. Address objections directly. Emphasize value proposition over features.
                    </p>
                  </div>
                )}

                {activeTab === 'notes' && (
                  <div>
                    <p className="mb-1 text-xs font-semibold text-foreground">Quick Notes</p>
                    <input
                      type="text"
                      className="w-full rounded border border-border bg-background p-1.5 text-xs text-foreground placeholder:text-muted-foreground"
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