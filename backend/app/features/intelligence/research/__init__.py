"""
Research Module - AI-powered multi-agent lead research

Components:
- knowledge_base.py: Structured storage for research findings
- prompts.py: Prompt templates for orchestrator and agents
- orchestrator.py: Coordinates multi-agent research workflow
"""

from .knowledge_base import KnowledgeBase, KnowledgeCategory, KnowledgeEntry
from .orchestrator import ResearchOrchestrator
from .prompts import ResearchPrompts

__all__ = [
    "KnowledgeBase",
    "KnowledgeEntry",
    "KnowledgeCategory",
    "ResearchPrompts",
    "ResearchOrchestrator",
]
