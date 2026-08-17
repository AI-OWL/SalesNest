'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Download, User, Bot } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

interface TranscriptMessage {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: string;
  duration?: number;
}

interface TranscriptData {
  session_id: string;
  transcript: TranscriptMessage[];
  duration_seconds: number;
  created_at: string;
}

export default function TranscriptPage() {
  const router = useRouter();
  const params = useParams();
  const { getToken } = useAuthStore();
  
  const sessionId = params.sessionId as string;
  
  const [transcript, setTranscript] = useState<TranscriptData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTranscript = async () => {
      if (!sessionId) {
        setError('No session ID provided');
        setIsLoading(false);
        return;
      }

      try {
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

        const response = await fetch(`${apiUrl}/api/training/sessions/${sessionId}/transcript`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch transcript');
        }

        const data = await response.json();
        setTranscript(data);

      } catch (err) {
        console.error('Error fetching transcript:', err);
        setError(err instanceof Error ? err.message : 'Failed to load transcript');
      } finally {
        setIsLoading(false);
      }
    };

    fetchTranscript();
  }, [sessionId, getToken]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatTimestamp = (timestamp: string) => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return timestamp;
    }
  };

  const hasTranscript = Boolean(
    transcript?.transcript?.some((msg) => typeof msg.text === 'string' && msg.text.trim().length > 0),
  );

  const handleDownload = () => {
    if (!transcript || !hasTranscript) return;

    const content = transcript.transcript.map((msg) =>
      `[${formatTimestamp(msg.timestamp)}] ${msg.speaker === 'user' ? 'You' : 'Hatch'}: ${msg.text}`
    ).join('\n\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript-${sessionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-2 border-muted-foreground/30 border-t-emerald-500"></div>
              <p className="mt-4 text-foreground font-medium">Loading transcript...</p>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (error || !transcript) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen">
            <div className="text-center max-w-md bg-card rounded-2xl p-8 shadow-lg border border-border">
              <div className="text-red-500 text-5xl mb-4">⚠️</div>
              <h2 className="text-2xl font-bold text-foreground mb-4">Transcript Not Available</h2>
              <p className="text-muted-foreground mb-6">{error || 'Transcript not found'}</p>
              <Button
                onClick={() => router.back()}
                className="bg-primary hover:bg-primary-hover text-white"
              >
                Go Back
              </Button>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen pb-8">{/* Added min-h-screen */}
          {/* Header */}
          <div className="bg-card border-b border-border py-6 px-8 sticky top-0 z-10">
            <div className="max-w-[1400px] mx-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => router.back()}
                    className="rounded-full w-12 h-12 bg-primary hover:bg-primary-hover text-white"
                  >
                    <ArrowLeft className="w-6 h-6" />
                  </Button>
                  <div>
                    <h1 className="text-3xl font-bold text-primary">CONVERSATION TRANSCRIPT</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                      Session Duration: {formatTime(transcript.duration_seconds)}
                    </p>
                  </div>
                </div>

                <Button
                  onClick={handleDownload}
                  disabled={!hasTranscript}
                  title={hasTranscript ? 'Download transcript' : 'No transcript available for this session'}
                  className="bg-primary hover:bg-primary-hover text-white flex items-center gap-2 disabled:opacity-45"
                >
                  <Download className="w-4 h-4" />
                  Download
                </Button>
              </div>
            </div>
          </div>

          {/* Transcript Messages */}
          <div className="max-w-[1400px] mx-auto px-8 py-8">
            <div className="space-y-6">
              {!hasTranscript ? (
                <div className="text-center py-16">
                  <div className="text-muted-foreground text-5xl mb-4">💬</div>
                  <h3 className="text-xl font-semibold text-foreground mb-2">No Transcript Available</h3>
                  <p className="text-muted-foreground">The conversation transcript is not available for this session.</p>
                </div>
              ) : (
                transcript.transcript.map((message, index) => (
                  <div
                    key={index}
                    className={`flex gap-4 ${
                      message.speaker === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {message.speaker === 'ai' && (
                      <div className="w-10 h-10 rounded-full bg-cyan-700 flex items-center justify-center flex-shrink-0">
                        <Bot className="w-5 h-5 text-white" />
                      </div>
                    )}

                    <div
                      className={`max-w-[70%] ${
                        message.speaker === 'user'
                          ? 'bg-primary text-white'
                          : 'bg-card border border-border'
                      } rounded-2xl p-4 shadow-sm`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-xs font-semibold uppercase tracking-wide ${
                          message.speaker === 'user' ? 'text-primary-foreground/80' : 'text-muted-foreground'
                        }`}>
                          {message.speaker === 'user' ? 'You' : 'Hatch Persona'}
                        </span>
                        <span className={`text-xs ${
                          message.speaker === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'
                        }`}>
                          {formatTimestamp(message.timestamp)}
                        </span>
                      </div>
                      <p className={`text-sm leading-relaxed ${
                        message.speaker === 'user' ? 'text-white' : 'text-foreground'
                      }`}>
                        {message.text}
                      </p>
                    </div>

                    {message.speaker === 'user' && (
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-secondary to-secondary flex items-center justify-center flex-shrink-0">
                        <User className="w-5 h-5 text-white" />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}