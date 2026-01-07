'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { 
  Zap, 
  Home,
  Users,
  PlayCircle,
  Trophy,
  Settings,
  Bell,
  LogOut,
  User,
  Mic,
  MicOff,
  Phone
} from 'lucide-react';

export default function TrainingCallPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signOut } = useAuthStore();
  const [activeNav, setActiveNav] = useState('leads');
  const [isMuted, setIsMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  // Get params from URL
  const leadId = searchParams.get('lead');
  const difficulty = searchParams.get('difficulty');
  const persona = searchParams.get('persona');

  // Timer for call duration
  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Simulate voice activity animation
  useEffect(() => {
    const interval = setInterval(() => {
      setIsListening(prev => !prev);
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  const handleSignOut = async () => {
    await signOut();
  };

  const handleEndCall = () => {
    // Navigate back to leads page or show results
    router.push('/leads');
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Home, path: '/' },
    { id: 'leads', label: 'Leads & Training', icon: Users, path: '/leads' },
    { id: 'sessions', label: 'Sessions', icon: PlayCircle, path: '/sessions' },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy, path: '/leaderboard' },
  ];

  const bottomNavItems = [
    { id: 'settings', label: 'Setting', icon: Settings, path: '/settings' },
    { id: 'notifications', label: 'Notifications', icon: Bell, path: '/notifications' },
  ];

  return (
    <ProtectedRoute>
      <div className="flex h-screen bg-background">
        
        {/* Sidebar Navigation */}
        <aside className="w-64 bg-slate-900 text-white flex flex-col">
          <div className="p-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                <Zap className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-2xl font-bold">SalesNest</h1>
            </div>
          </div>

          <nav className="flex-1 px-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setActiveNav(item.id);
                  router.push(item.path);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeNav === item.id
                    ? 'bg-rose-500 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <item.icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="px-3 space-y-1 mb-4">
            {bottomNavItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setActiveNav(item.id);
                  router.push(item.path);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors"
              >
                <item.icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="p-4 border-t border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-rose-500 rounded-full flex items-center justify-center">
                <User className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm">{user?.user_metadata?.full_name || 'User'}</p>
                <p className="text-xs text-slate-400">Sales</p>
              </div>
              <button 
                onClick={handleSignOut}
                className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content - Call Screen */}
        <main className="flex-1 bg-gray-50 flex items-center justify-center">
          <div className="max-w-2xl w-full p-8">
            
            {/* Call Info Header */}
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Training Session in Progress
              </h2>
              <p className="text-muted-foreground">
                Difficulty: <span className="font-semibold capitalize">{difficulty || 'Medium'}</span> • 
                Persona: <span className="font-semibold capitalize">{persona || 'Male'}</span>
              </p>
              <p className="text-lg font-semibold text-rose-600 mt-2">
                {formatTime(callDuration)}
              </p>
            </div>

            {/* Active Call Modal/Card */}
            <div className="bg-white rounded-2xl shadow-2xl p-12">
              
              {/* Avatar/Waveform Circle */}
              <div className="flex items-center justify-center mb-12">
                <div className={`relative transition-all duration-300 ${
                  isListening ? 'scale-105' : 'scale-100'
                }`}>
                  {/* Outer pulse ring */}
                  <div className={`absolute inset-0 rounded-full bg-rose-400/20 ${
                    isListening ? 'animate-ping' : ''
                  }`} style={{ width: '280px', height: '280px' }} />
                  
                  {/* Main circle */}
                  <div className={`relative w-64 h-64 rounded-full flex items-center justify-center transition-all ${
                    isListening 
                      ? 'bg-gradient-to-br from-rose-400 to-pink-500' 
                      : 'bg-gradient-to-br from-gray-300 to-gray-400'
                  }`}>
                    {/* Icon in center */}
                    <div className="text-white">
                      {persona === 'male' ? (
                        <span className="text-8xl">👨‍💼</span>
                      ) : (
                        <span className="text-8xl">👩‍💼</span>
                      )}
                    </div>
                  </div>

                  {/* Voice indicator dots */}
                  {isListening && (
                    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-2">
                      <div className="w-2 h-2 rounded-full bg-white animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="w-2 h-2 rounded-full bg-white animate-bounce" style={{ animationDelay: '150ms' }} />
                      <div className="w-2 h-2 rounded-full bg-white animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  )}
                </div>
              </div>

              {/* Status Text */}
              <div className="text-center mb-8">
                <p className="text-lg font-medium text-foreground">
                  {isListening ? 'AI is speaking...' : 'Listening...'}
                </p>
              </div>

              {/* Control Buttons */}
              <div className="flex items-center justify-center gap-4 mb-8">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setIsMuted(!isMuted)}
                  className="w-16 h-16 rounded-full p-0"
                >
                  {isMuted ? (
                    <MicOff className="w-6 h-6" />
                  ) : (
                    <Mic className="w-6 h-6" />
                  )}
                </Button>
              </div>

              {/* End Call Button */}
              <Button 
                variant="destructive"
                size="lg"
                onClick={handleEndCall}
                className="w-full bg-gray-400 hover:bg-gray-500 text-white py-6 text-lg font-semibold"
              >
                <Phone className="w-5 h-5 mr-2" />
                End Call
              </Button>

            </div>

            {/* Tips */}
            <div className="mt-8 text-center">
              <p className="text-sm text-muted-foreground">
                💡 Tip: Speak clearly and naturally. The AI will respond to your questions and objections.
              </p>
            </div>

          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}