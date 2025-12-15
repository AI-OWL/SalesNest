"""
Audio Analyzer

Uses GPT-4o to analyze sales call audio for tonality, pacing, pauses,
filler words, and overall vocal performance.
"""
import base64
import json
from typing import Dict, Any, Optional, List
from openai import OpenAI


class AudioAnalyzer:
    """
    Analyzes audio recordings using GPT-4o's audio understanding capabilities.

    Evaluates vocal characteristics that can't be assessed from transcript alone:
    - Tone and emotional delivery
    - Speaking pace (words per minute)
    - Pause patterns and response delays
    - Filler words (um, uh, like, you know)
    - Confidence and energy in voice
    """

    AUDIO_ANALYSIS_PROMPT = """You are an expert sales coach analyzing a sales rep's voice recording from a training call.

Listen carefully to the audio and evaluate the speaker's VOCAL performance (not the content - that's analyzed separately).

Analyze these dimensions:

1. **Vocal Confidence** (0-100)
   - Does the voice sound confident and authoritative?
   - Are there signs of nervousness (shaky voice, rushing)?
   - Is the tone assertive without being aggressive?

2. **Energy & Enthusiasm** (0-100)
   - Does the speaker sound engaged and energetic?
   - Is there appropriate variation in tone (not monotone)?
   - Does the energy match what you'd expect in a sales conversation?

3. **Speaking Pace** (0-100)
   - Is the pace appropriate (not too fast, not too slow)?
   - Are there natural pauses for emphasis?
   - Score 100 for ideal pace (~150 words/min), lower for too fast/slow

4. **Filler Words** (0-100)
   - Count filler words: um, uh, like, you know, so, basically, actually
   - 100 = no fillers, subtract points for each filler
   - Note: Some fillers are natural, excessive use is the problem

5. **Pause Quality** (0-100)
   - Are pauses used strategically (for emphasis, to let points land)?
   - Are there awkward silences or too-long response delays?
   - Does the speaker give space for the other party?

6. **Overall Vocal Score** (0-100)
   - Weighted average considering all above factors

Also provide:
- **Estimated Words Per Minute**: Your estimate of their speaking pace
- **Filler Word Count**: Approximate count of filler words heard
- **Key Vocal Strengths**: 2-3 specific vocal strengths
- **Vocal Improvements**: 2-3 specific things to improve vocally

Respond in JSON format only:
{
  "scores": {
    "vocal_confidence": 85,
    "energy_enthusiasm": 80,
    "speaking_pace": 75,
    "filler_words": 70,
    "pause_quality": 85,
    "overall_vocal": 79
  },
  "metrics": {
    "estimated_wpm": 160,
    "filler_word_count": 8,
    "notable_fillers": ["um", "like"]
  },
  "vocal_strengths": ["Strong confident tone", "Good energy throughout"],
  "vocal_improvements": ["Reduce filler words", "Slow down slightly in key moments"]
}"""

    def __init__(self, api_key: str):
        """
        Initialize audio analyzer.

        Args:
            api_key: OpenAI API key
        """
        self.client = OpenAI(api_key=api_key)

    def analyze_audio(
        self,
        audio_data: bytes,
        duration_seconds: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Analyze audio recording for vocal performance.

        Args:
            audio_data: WAV audio file bytes
            duration_seconds: Optional duration for context

        Returns:
            Dict with vocal scores and metrics
        """
        # Encode audio as base64 for API
        audio_base64 = base64.b64encode(audio_data).decode('utf-8')

        # Build context message
        context = ""
        if duration_seconds:
            context = f"\n\nAudio duration: {duration_seconds:.1f} seconds"

        try:
            # Call GPT-4o with audio input
            response = self.client.chat.completions.create(
                model="gpt-4o-mini-audio-preview-2024-12-17",
                modalities=["text"],
                messages=[
                    {
                        "role": "system",
                        "content": self.AUDIO_ANALYSIS_PROMPT
                    },
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": f"Please analyze this sales rep's vocal performance in the following audio recording.{context}"
                            },
                            {
                                "type": "input_audio",
                                "input_audio": {
                                    "data": audio_base64,
                                    "format": "wav"
                                }
                            }
                        ]
                    }
                ],
                temperature=0.3  # Lower temperature for consistent scoring
            )

            # Parse response
            content = response.choices[0].message.content

            # Extract JSON from response (handle potential markdown wrapping)
            if "```json" in content:
                content = content.split("```json")[1].split("```")[0]
            elif "```" in content:
                content = content.split("```")[1].split("```")[0]

            result = json.loads(content.strip())
            return result

        except Exception as e:
            print(f"Error analyzing audio: {e}")
            return self._generate_fallback_scores()

    def _generate_fallback_scores(self) -> Dict[str, Any]:
        """
        Generate fallback scores if audio analysis fails.

        Returns:
            Dict with neutral scores
        """
        return {
            "scores": {
                "vocal_confidence": 70,
                "energy_enthusiasm": 70,
                "speaking_pace": 70,
                "filler_words": 70,
                "pause_quality": 70,
                "overall_vocal": 70
            },
            "metrics": {
                "estimated_wpm": 0,
                "filler_word_count": 0,
                "notable_fillers": []
            },
            "vocal_strengths": [
                "Audio analysis unavailable",
                "Scores based on defaults"
            ],
            "vocal_improvements": [
                "Re-run analysis when available",
                "Check audio file format"
            ],
            "analysis_error": True
        }

    def analyze_audio_from_path(
        self,
        audio_path: str,
        duration_seconds: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Analyze audio from a file path.

        Args:
            audio_path: Path to WAV audio file
            duration_seconds: Optional duration for context

        Returns:
            Dict with vocal scores and metrics
        """
        try:
            with open(audio_path, "rb") as f:
                audio_data = f.read()
            return self.analyze_audio(audio_data, duration_seconds)
        except FileNotFoundError:
            print(f"Audio file not found: {audio_path}")
            return self._generate_fallback_scores()
        except Exception as e:
            print(f"Error reading audio file: {e}")
            return self._generate_fallback_scores()
