import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface SessionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: {
    id: number;
    title: string;
    score: number;
    transcript?: string;
    metrics?: {
      clarity: number;
      confidence: number;
      pace: number;
      engagement: number;
    };
    feedback?: string;
  };
  onPracticeAgain?: () => void;
}

export function SessionDetailModal({ 
  isOpen, 
  onClose, 
  session,
  onPracticeAgain 
}: SessionDetailModalProps) {
  if (!isOpen) return null;

  const defaultMetrics = {
    clarity: 85,
    confidence: 78,
    pace: 90,
    engagement: 82
  };

  const metrics = session.metrics || defaultMetrics;

  const defaultTranscript = `Sales Rep: Good morning! Thanks for taking my call. I'm reaching out because I noticed your company has been expanding rapidly, and I wanted to share how our solution has helped similar companies streamline their operations.

Prospect: Hi, yes we've been growing quite fast. What exactly does your solution do?

Sales Rep: Great question! We provide an AI-powered sales training platform that helps teams improve their closing rates by up to 40%. Our customers typically see results within the first month.

Prospect: That sounds interesting. Can you tell me more about the pricing?

Sales Rep: Absolutely. Our pricing is flexible based on team size. For a team of your size, we're looking at around $2,000 per month, which includes unlimited training sessions and dedicated support.

Prospect: I see. Let me discuss this with my team and get back to you.

Sales Rep: Of course! I'll send over some case studies and we can schedule a follow-up call next week. Does Tuesday at 2pm work for you?`;

  const defaultFeedback = `Great job on this call! Here are some key insights:

**Strengths:**
- Excellent opening - you established credibility quickly
- Good use of social proof with the "40% improvement" statistic
- You handled the pricing objection smoothly
- Strong close with a specific next step

**Areas for Improvement:**
- Try to ask more discovery questions before presenting the solution
- When they asked about pricing, consider exploring their budget first
- The pace was slightly fast in the middle section - try to slow down and let the prospect process

**Next Steps:**
Focus on asking open-ended questions like "What challenges are you currently facing with your sales process?" before jumping into your pitch.`;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="bg-gray-100 px-6 py-4 border-b flex items-center justify-between">
          <h2 className="text-2xl font-bold text-foreground">{session.title}</h2>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
          <div className="grid grid-cols-2 gap-6">
            
            {/* Left Column */}
            <div className="space-y-6">
              
              {/* Session Score */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Session Score</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-center">
                    <p className="text-6xl font-bold text-foreground">{session.score}</p>
                    <p className="text-sm text-muted-foreground mt-2">Out of 100</p>
                  </div>
                </CardContent>
              </Card>

              {/* Performance Metrics */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Performance Metrics</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium">Clarity</span>
                      <span className="text-sm font-semibold">{metrics.clarity}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-200 rounded-full">
                      <div 
                        className="h-full bg-gradient-to-r from-blue-400 to-blue-600 rounded-full"
                        style={{ width: `${metrics.clarity}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium">Confidence</span>
                      <span className="text-sm font-semibold">{metrics.confidence}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-200 rounded-full">
                      <div 
                        className="h-full bg-gradient-to-r from-green-400 to-green-600 rounded-full"
                        style={{ width: `${metrics.confidence}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium">Pace</span>
                      <span className="text-sm font-semibold">{metrics.pace}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-200 rounded-full">
                      <div 
                        className="h-full bg-gradient-to-r from-yellow-400 to-yellow-600 rounded-full"
                        style={{ width: `${metrics.pace}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium">Engagement</span>
                      <span className="text-sm font-semibold">{metrics.engagement}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-200 rounded-full">
                      <div 
                        className="h-full bg-gradient-to-r from-purple-400 to-purple-600 rounded-full"
                        style={{ width: `${metrics.engagement}%` }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* AI Coaching Feedback */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">AI Coaching Feedback</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-sm max-w-none">
                    <p className="text-sm text-foreground whitespace-pre-line">
                      {session.feedback || defaultFeedback}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column - Conversational Transcript */}
            <div>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle className="text-lg">Conversational Transcript</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4 text-sm">
                    <p className="text-foreground whitespace-pre-line leading-relaxed">
                      {session.transcript || defaultTranscript}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-6 py-4 border-t flex justify-end gap-3">
          <Button 
            variant="outline" 
            onClick={onClose}
            className="min-w-[120px]"
          >
            Close
          </Button>
          <Button 
            variant="default"
            onClick={() => {
              onPracticeAgain?.();
              onClose();
            }}
            className="min-w-[140px] bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600"
          >
            Practice Again
          </Button>
        </div>
      </div>
    </div>
  );
}