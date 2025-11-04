'use client';

/**
 * SalesNest Home Page
 *
 * Landing page with navigation to all features
 */

import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Zap, History, Users, MessageSquare, Trophy, LogOut } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

export default function Home() {
  const router = useRouter();
  const { user, signOut } = useAuthStore();

  const handleLogout = async () => {
    await signOut();
    router.push('/auth/login');
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50">
        {/* Header with Logout */}
        <div className="container mx-auto px-6 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Zap className="w-6 h-6 text-purple-600" />
              <span className="font-bold text-lg text-gray-800">SalesNest</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                {user?.email}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="gap-2"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </Button>
            </div>
          </div>
        </div>

        {/* Hero Section */}
        <div className="container mx-auto px-6 py-8 text-center">
          <h1 className="text-6xl font-bold text-gray-800 mb-4">
            Welcome to SalesNest 🎯
          </h1>
          <p className="text-2xl text-gray-600 mb-12">
            AI-powered sales training platform
          </p>

          {/* Quick Start */}
          <Button
            size="lg"
            onClick={() => router.push('/training')}
            className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-xl px-8 py-6"
          >
            <Zap className="w-6 h-6 mr-2" />
            Start Training Now
          </Button>
        </div>

        {/* Feature Cards */}
        <div className="container mx-auto px-6 pb-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Voice Training */}
          <Card
            className="hover:shadow-xl transition-shadow cursor-pointer border-2 border-transparent hover:border-purple-300"
            onClick={() => router.push('/training')}
          >
            <CardHeader>
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <MessageSquare className="w-6 h-6 text-purple-600" />
              </div>
              <CardTitle>Voice Training</CardTitle>
              <CardDescription>
                Practice with AI buyer personas in real-time voice conversations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full">
                Choose Persona
              </Button>
            </CardContent>
          </Card>

          {/* Session History */}
          <Card
            className="hover:shadow-xl transition-shadow cursor-pointer border-2 border-transparent hover:border-blue-300"
            onClick={() => router.push('/history')}
          >
            <CardHeader>
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <History className="w-6 h-6 text-blue-600" />
              </div>
              <CardTitle>Training History</CardTitle>
              <CardDescription>
                Review past sessions, transcripts, and performance scores
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full">
                View History
              </Button>
            </CardContent>
          </Card>

          {/* Team Dashboard */}
          <Card
            className="hover:shadow-xl transition-shadow cursor-pointer border-2 border-transparent hover:border-green-300"
            onClick={() => router.push('/dashboard')}
          >
            <CardHeader>
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                <Users className="w-6 h-6 text-green-600" />
              </div>
              <CardTitle>Team Dashboard</CardTitle>
              <CardDescription>
                See team leaderboard and compete with colleagues
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full">
                View Dashboard
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* How It Works */}
        <div className="mt-16">
          <h2 className="text-3xl font-bold text-center text-gray-800 mb-12">
            How It Works
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="text-center">
              <div className="w-16 h-16 bg-purple-500 text-white rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-4">
                1
              </div>
              <h3 className="font-semibold text-lg mb-2">Choose a Persona</h3>
              <p className="text-gray-600 text-sm">
                Select from 6 DISC-based buyer personalities
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-pink-500 text-white rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-4">
                2
              </div>
              <h3 className="font-semibold text-lg mb-2">Start Conversation</h3>
              <p className="text-gray-600 text-sm">
                Practice your pitch in a real-time voice call
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-orange-500 text-white rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-4">
                3
              </div>
              <h3 className="font-semibold text-lg mb-2">Get Scored</h3>
              <p className="text-gray-600 text-sm">
                AI analyzes your performance across 4 dimensions
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-blue-500 text-white rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-4">
                4
              </div>
              <h3 className="font-semibold text-lg mb-2">Improve & Compete</h3>
              <p className="text-gray-600 text-sm">
                Review feedback and climb the team leaderboard
              </p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="mt-16 text-center bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl p-12 text-white">
          <h2 className="text-4xl font-bold mb-4">
            Ready to Level Up Your Sales Skills?
          </h2>
          <p className="text-xl mb-8 opacity-90">
            Join your team and start practicing with AI today
          </p>
          <div className="flex gap-4 justify-center">
            <Button
              size="lg"
              onClick={() => router.push('/training')}
              className="bg-white text-purple-600 hover:bg-gray-100"
            >
              <Zap className="w-5 h-5 mr-2" />
              Start Training
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => router.push('/dashboard')}
              className="border-white text-white hover:bg-white/10"
            >
              <Trophy className="w-5 h-5 mr-2" />
              View Leaderboard
            </Button>
          </div>
        </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
