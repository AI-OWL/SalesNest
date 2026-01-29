"""
Emotional Voice Control Manager

Allows dynamic switching of bot emotions during conversation based on:
- Scenario triggers (user mentions budget -> switch to concerned)
- Time-based (start friendly, become impatient if call goes long)
- Sentiment analysis of user speech
- Manual control from admin panel
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Literal
from enum import Enum


class EmotionTrigger(Enum):
    """Types of emotion triggers"""
    MANUAL = "manual"           # Admin manually changes emotion
    KEYWORD = "keyword"         # Specific words trigger emotion
    SENTIMENT = "sentiment"     # User sentiment triggers emotion
    TIME_BASED = "time_based"   # Time in call triggers emotion
    PERSONA_STATE = "persona_state"  # Persona state machine


@dataclass
class EmotionRule:
    """Rule for when to switch emotions"""
    trigger_type: EmotionTrigger
    target_emotion: str
    condition: Dict  # Condition parameters
    priority: int = 5  # Higher = more important
    

class EmotionalVoiceController:
    """
    Controls emotional state of voice bot during conversation.
    
    Supports:
    - Keyword-based emotion switching
    - Time-based emotion progression
    - Manual emotion control
    - Persona-specific emotion rules
    """
    
    # Default emotion rules for different personas
    DEFAULT_RULES_BY_DISC = {
        "D": [
            # Dominant: Starts businesslike, becomes impatient if wasting time
            EmotionRule(
                trigger_type=EmotionTrigger.TIME_BASED,
                target_emotion="businesslike",
                condition={"min_seconds": 0},
                priority=1
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.TIME_BASED,
                target_emotion="frustrated",
                condition={"min_seconds": 300, "max_progress": 30},  # 5min with <30% progress
                priority=8
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.KEYWORD,
                target_emotion="skeptical",
                condition={"keywords": ["guarantee", "promise", "trust me"]},
                priority=6
            ),
        ],
        "I": [
            # Influential: Starts enthusiastic, stays friendly
            EmotionRule(
                trigger_type=EmotionTrigger.TIME_BASED,
                target_emotion="enthusiastic",
                condition={"min_seconds": 0},
                priority=1
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.KEYWORD,
                target_emotion="curious",
                condition={"keywords": ["story", "case study", "example", "like you"]},
                priority=5
            ),
        ],
        "S": [
            # Steady: Starts cautious, warms up if treated well
            EmotionRule(
                trigger_type=EmotionTrigger.TIME_BASED,
                target_emotion="neutral",
                condition={"min_seconds": 0},
                priority=1
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.TIME_BASED,
                target_emotion="friendly",
                condition={"min_seconds": 180},  # After 3min, warm up
                priority=4
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.KEYWORD,
                target_emotion="confused",
                condition={"keywords": ["complex", "complicated", "technical"]},
                priority=6
            ),
        ],
        "C": [
            # Conscientious: Starts skeptical, needs data
            EmotionRule(
                trigger_type=EmotionTrigger.TIME_BASED,
                target_emotion="skeptical",
                condition={"min_seconds": 0},
                priority=1
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.KEYWORD,
                target_emotion="curious",
                condition={"keywords": ["data", "study", "research", "proven", "statistics"]},
                priority=7
            ),
            EmotionRule(
                trigger_type=EmotionTrigger.KEYWORD,
                target_emotion="frustrated",
                condition={"keywords": ["believe me", "trust", "feeling"]},
                priority=8
            ),
        ]
    }
    
    # Keyword-based triggers (universal)
    UNIVERSAL_KEYWORD_RULES = [
        EmotionRule(
            trigger_type=EmotionTrigger.KEYWORD,
            target_emotion="skeptical",
            condition={"keywords": ["expensive", "cost", "price", "budget"]},
            priority=6
        ),
        EmotionRule(
            trigger_type=EmotionTrigger.KEYWORD,
            target_emotion="curious",
            condition={"keywords": ["roi", "results", "success", "case study"]},
            priority=5
        ),
        EmotionRule(
            trigger_type=EmotionTrigger.KEYWORD,
            target_emotion="confused",
            condition={"keywords": ["confused", "don't understand", "what do you mean"]},
            priority=7
        ),
    ]

    def __init__(
        self,
        disc_type: str,
        session_start_time: datetime,
        custom_rules: Optional[List[EmotionRule]] = None
    ):
        """
        Initialize emotional controller.
        
        Args:
            disc_type: DISC personality type (D, I, S, C)
            session_start_time: When the session started
            custom_rules: Optional custom emotion rules
        """
        self.disc_type = disc_type
        self.session_start_time = session_start_time
        self.current_emotion = "neutral"
        self.emotion_history: List[Dict] = []
        
        # Load rules
        self.rules: List[EmotionRule] = []
        self.rules.extend(self.DEFAULT_RULES_BY_DISC.get(disc_type, []))
        self.rules.extend(self.UNIVERSAL_KEYWORD_RULES)
        if custom_rules:
            self.rules.extend(custom_rules)
        
        # Sort by priority (highest first)
        self.rules.sort(key=lambda r: r.priority, reverse=True)

    def check_emotion_change(
        self,
        user_transcript: str,
        conversation_progress: int = 0,  # 0-100 scale
    ) -> Optional[str]:
        """
        Check if emotion should change based on current state.
        
        Args:
            user_transcript: What the user just said
            conversation_progress: Estimated conversation progress (0-100)
            
        Returns:
            New emotion if should change, None otherwise
        """
        session_duration = (datetime.now() - self.session_start_time).total_seconds()
        user_text_lower = user_transcript.lower()
        
        # Check each rule in priority order
        for rule in self.rules:
            if rule.trigger_type == EmotionTrigger.KEYWORD:
                # Check if any keywords match
                keywords = rule.condition.get("keywords", [])
                if any(kw.lower() in user_text_lower for kw in keywords):
                    return rule.target_emotion
                    
            elif rule.trigger_type == EmotionTrigger.TIME_BASED:
                # Check time-based conditions
                min_seconds = rule.condition.get("min_seconds", 0)
                max_seconds = rule.condition.get("max_seconds", float('inf'))
                max_progress = rule.condition.get("max_progress", 100)
                
                if (min_seconds <= session_duration <= max_seconds and 
                    conversation_progress <= max_progress):
                    return rule.target_emotion
        
        return None

    def update_emotion(self, new_emotion: str, trigger: str = "manual") -> None:
        """
        Update current emotion and log history.
        
        Args:
            new_emotion: New emotional state
            trigger: What triggered the change
        """
        if new_emotion != self.current_emotion:
            self.emotion_history.append({
                "timestamp": datetime.now(),
                "from_emotion": self.current_emotion,
                "to_emotion": new_emotion,
                "trigger": trigger
            })
            self.current_emotion = new_emotion
            print(f"[Emotion] Changed from {self.emotion_history[-1]['from_emotion']} "
                  f"-> {new_emotion} (trigger: {trigger})")

    def get_emotion_summary(self) -> Dict:
        """Get summary of emotional states during session"""
        if not self.emotion_history:
            return {
                "current_emotion": self.current_emotion,
                "changes": 0,
                "history": []
            }
        
        return {
            "current_emotion": self.current_emotion,
            "changes": len(self.emotion_history),
            "history": [
                {
                    "timestamp": e["timestamp"].isoformat(),
                    "emotion": e["to_emotion"],
                    "trigger": e["trigger"]
                }
                for e in self.emotion_history
            ],
            "session_duration_seconds": (
                datetime.now() - self.session_start_time
            ).total_seconds()
        }


# Example usage scenarios
SCENARIO_EMOTION_MAPS = {
    "budget_constrained": [
        # Buyer has tight budget - be more understanding
        EmotionRule(
            trigger_type=EmotionTrigger.MANUAL,
            target_emotion="friendly",
            condition={},
            priority=10
        ),
        EmotionRule(
            trigger_type=EmotionTrigger.KEYWORD,
            target_emotion="curious",
            condition={"keywords": ["value", "affordable", "cost-effective"]},
            priority=8
        ),
    ],
    "urgent_need": [
        # Buyer needs solution quickly - be more direct
        EmotionRule(
            trigger_type=EmotionTrigger.MANUAL,
            target_emotion="businesslike",
            condition={},
            priority=10
        ),
        EmotionRule(
            trigger_type=EmotionTrigger.TIME_BASED,
            target_emotion="frustrated",
            condition={"min_seconds": 120},  # Get frustrated if call is slow
            priority=8
        ),
    ],
    "tire_kicker": [
        # Buyer just browsing - be skeptical
        EmotionRule(
            trigger_type=EmotionTrigger.MANUAL,
            target_emotion="skeptical",
            condition={},
            priority=10
        ),
        EmotionRule(
            trigger_type=EmotionTrigger.TIME_BASED,
            target_emotion="tired",
            condition={"min_seconds": 240},  # Get tired of time wasting
            priority=8
        ),
    ],
}


def get_scenario_rules(scenario: str) -> List[EmotionRule]:
    """Get emotion rules for a specific scenario"""
    return SCENARIO_EMOTION_MAPS.get(scenario, [])