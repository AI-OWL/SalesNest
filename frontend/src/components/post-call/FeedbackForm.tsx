'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/authFetch';
import { Button } from '@/components/ui/button';

export interface FeedbackPayload {
  overall_rating: number | null;
  ai_realisticness: string | null;
  difficulty_felt: string | null;
  voice_quality_rating: number | null;
  skills_practiced: string[];
  session_mood: string | null;
  improvement_suggestion: string;
  would_recommend: boolean | null;
}

interface FeedbackFormProps {
  sessionId: string;
  scenarioTitle: string;
  personaName: string;
  onSubmit: (feedback: FeedbackPayload) => void;
  onSkip: () => void;
}

const SKILLS = [
  { id: 'objection_handling', label: 'Objection handling' },
  { id: 'rapport_building', label: 'Rapport building' },
  { id: 'needs_discovery', label: 'Needs discovery' },
  { id: 'price_negotiation', label: 'Price negotiation' },
  { id: 'active_listening', label: 'Active listening' },
  { id: 'closing', label: 'Closing' },
  { id: 'empathy', label: 'Empathy' },
];

const MOODS = [
  { id: 'confident', emoji: '💪', label: 'Confident' },
  { id: 'motivated', emoji: '🔥', label: 'Motivated' },
  { id: 'neutral', emoji: '😐', label: 'Neutral' },
  { id: 'frustrated', emoji: '😤', label: 'Frustrated' },
  { id: 'overwhelmed', emoji: '😓', label: 'Overwhelmed' },
];

export function FeedbackForm({
  sessionId,
  scenarioTitle,
  personaName,
  onSubmit,
  onSkip,
}: FeedbackFormProps) {
  const [showSkip, setShowSkip] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [realisticness, setRealisticness] = useState<string | null>(null);
  const [difficultyFelt, setDifficultyFelt] = useState<string | null>(null);
  const [voiceQuality, setVoiceQuality] = useState<number | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [mood, setMood] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState('');
  const [wouldRecommend, setWouldRecommend] = useState<boolean | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setShowSkip(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  const toggleSkill = (skillId: string) => {
    setSkills((prev) =>
      prev.includes(skillId) ? prev.filter((s) => s !== skillId) : [...prev, skillId],
    );
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    const payload: FeedbackPayload = {
      overall_rating: rating,
      ai_realisticness: realisticness,
      difficulty_felt: difficultyFelt,
      voice_quality_rating: voiceQuality,
      skills_practiced: skills,
      session_mood: mood,
      improvement_suggestion: suggestion,
      would_recommend: wouldRecommend,
    };

    try {
      const res = await api.post(`/api/training/sessions/${sessionId}/feedback`, {
        overall_rating: payload.overall_rating ?? undefined,
        ai_realisticness: payload.ai_realisticness ?? undefined,
        difficulty_felt: payload.difficulty_felt ?? undefined,
        voice_quality_rating: payload.voice_quality_rating ?? undefined,
        skills_practiced: payload.skills_practiced,
        session_mood: payload.session_mood ?? undefined,
        improvement_suggestion: payload.improvement_suggestion || undefined,
        would_recommend: payload.would_recommend ?? undefined,
      });
      if (res.error && process.env.NODE_ENV === 'development') {
        console.warn('[feedback]', res.error);
      }
    } finally {
      setIsSubmitting(false);
    }

    onSubmit(payload);
  };

  const displayRating = hoverRating ?? rating;

  return (
    <div className="feedback-form">
      <div className="feedback-form__inner">
        <div className="feedback-form__header">
          <p className="feedback-form__context">
            {scenarioTitle || 'Voice session'} · {personaName}
          </p>
          <h2 className="feedback-form__title">How was your session?</h2>
          <p className="feedback-form__subtitle">
            Your answers help us improve the AI personas
          </p>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">Overall session quality</label>
          <div className="star-rating" role="group" aria-label="Rate session 1 to 5 stars">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                className={`star-rating__star ${displayRating && star <= displayRating ? 'star-rating__star--filled' : ''}`}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(null)}
                aria-label={`${star} star${star > 1 ? 's' : ''}`}
              >
                ★
              </button>
            ))}
          </div>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">How realistic did the AI feel?</label>
          <div className="chip-group chip-group--wrap" role="group">
            {[
              { id: 'not_realistic', label: 'Not realistic' },
              { id: 'somewhat_realistic', label: 'Somewhat' },
              { id: 'very_realistic', label: 'Very realistic' },
              { id: 'indistinguishable_from_real', label: 'Like a real person' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip ${realisticness === opt.id ? 'chip--selected' : ''}`}
                onClick={() => setRealisticness(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">How did the difficulty feel?</label>
          <div className="chip-group" role="group">
            {[
              { id: 'too_easy', label: 'Too easy' },
              { id: 'just_right', label: 'Just right' },
              { id: 'too_hard', label: 'Too hard' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip ${difficultyFelt === opt.id ? 'chip--selected' : ''}`}
                onClick={() => setDifficultyFelt(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">
            Voice quality
            {voiceQuality != null && (
              <span className="feedback-section__value">{voiceQuality}/5</span>
            )}
          </label>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={voiceQuality ?? 3}
            onChange={(e) => setVoiceQuality(Number(e.target.value))}
            className="voice-quality-slider"
            aria-label="Rate voice quality 1 to 5"
          />
          <div className="slider-labels">
            <span>Robotic</span>
            <span>Human-like</span>
          </div>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">
            Which skills did you practice?{' '}
            <span className="feedback-section__hint">(pick all that apply)</span>
          </label>
          <div className="chip-group chip-group--wrap" role="group">
            {SKILLS.map((skill) => (
              <button
                key={skill.id}
                type="button"
                className={`chip ${skills.includes(skill.id) ? 'chip--selected' : ''}`}
                onClick={() => toggleSkill(skill.id)}
                aria-pressed={skills.includes(skill.id)}
              >
                {skill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">How do you feel after this session?</label>
          <div className="mood-group" role="group">
            {MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mood-btn ${mood === m.id ? 'mood-btn--selected' : ''}`}
                onClick={() => setMood(m.id)}
                aria-label={m.label}
                aria-pressed={mood === m.id}
              >
                <span className="mood-btn__emoji">{m.emoji}</span>
                <span className="mood-btn__label">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label" htmlFor="suggestion">
            One thing we could improve <span className="feedback-section__hint">(optional)</span>
          </label>
          <textarea
            id="suggestion"
            className="feedback-textarea"
            placeholder="The persona felt too agreeable on the price objection…"
            value={suggestion}
            onChange={(e) => setSuggestion(e.target.value)}
            rows={3}
            maxLength={280}
          />
          {suggestion.length > 0 && (
            <span className="feedback-char-count">{suggestion.length}/280</span>
          )}
        </div>

        <div className="feedback-section">
          <label className="feedback-section__label">Recommend this scenario?</label>
          <div className="chip-group" role="group">
            <button
              type="button"
              className={`chip ${wouldRecommend === true ? 'chip--selected' : ''}`}
              onClick={() => setWouldRecommend(true)}
            >
              Yes
            </button>
            <button
              type="button"
              className={`chip ${wouldRecommend === false ? 'chip--selected' : ''}`}
              onClick={() => setWouldRecommend(false)}
            >
              No
            </button>
          </div>
        </div>

        <div className="feedback-form__actions">
          <Button className="w-full" size="lg" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'See my results'}
          </Button>
          {showSkip && (
            <Button type="button" variant="ghost" className="w-full" onClick={onSkip}>
              Skip feedback
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
