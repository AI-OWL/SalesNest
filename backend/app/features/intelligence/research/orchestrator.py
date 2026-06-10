"""
Research Orchestrator - Coordinates multi-agent lead research

Ported from PeopleFinderAI with full function calling implementation:
- Uses Google Gemini for planning and agent execution
- Implements proper function calling with search/view_page/add_knowledge tools
- Supports multi-step tool execution (up to 100 steps per agent)
- Streams progress events including tool calls and results
- Maintains structured knowledge base

FM-2 FIX (production): Minimal LinkedIn identity gate.
If a LinkedIn profile URL is provided as input, only `add_knowledge()` entries
whose `source_url` is that SAME LinkedIn profile (linkedin.com/in/...) are allowed.
Other LinkedIn profiles are blocked. Non-LinkedIn sources pass through unchanged.
"""

import asyncio
import json
import logging
import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, AsyncGenerator, Dict, List, Optional

import httpx

from app.config import settings

from ..cache import get_cache
from ..search import fetch_page, search
from .identity_card import IdentityCard, _normalize_linkedin_profile_url, build_identity_card
from .identity_gate import GateResult, check_identity
from .knowledge_base import KnowledgeBase
from .prompts import ResearchPrompts

logger = logging.getLogger(__name__)

# Maximum number of tool call steps per agent (prevents infinite loops)
# 30 steps gives agents enough room to search, view pages, and add knowledge
MAX_STEPS = 30


@dataclass
class AgentTask:
    """A single agent task from the research plan"""

    name: str
    focus: str
    prompt: str
    depends_on: List[str] = field(default_factory=list)
    status: str = "pending"  # pending, running, completed, failed
    result: Optional[str] = None


@dataclass
class ResearchPlan:
    """Research plan created by the orchestrator"""

    summary: str
    agents: List[AgentTask]
    created_at: datetime = field(default_factory=datetime.utcnow)


@dataclass
class ResearchEvent:
    """Event emitted during research for SSE streaming"""

    event_type: str  # plan, agent_start, agent_complete, tool_call, tool_result, knowledge, text_delta, error, complete
    agent_name: Optional[str] = None
    message: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    timestamp: datetime = field(default_factory=datetime.utcnow)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": self.event_type,
            "agent": self.agent_name,
            "message": self.message,
            "data": self.data,
            "timestamp": self.timestamp.isoformat(),
        }


# Tool definitions for Gemini function calling
TOOL_DEFINITIONS = [
    {
        "name": "search",
        "description": "Perform a web search and return titles, URLs, and snippets. Use concise 2-4 word queries.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "The search query (2-4 words recommended)",
                }
            },
            "required": ["query"],
        },
    },
    {
        "name": "view_page",
        "description": "Fetch and read the text content of a webpage URL. Use for LinkedIn profiles, company pages, news articles, etc.",
        "parameters": {
            "type": "object",
            "properties": {
                "url": {
                    "type": "string",
                    "description": "The URL to fetch content from",
                }
            },
            "required": ["url"],
        },
    },
    {
        "name": "add_knowledge",
        "description": "Store a fact in the shared knowledge base. Call this for EVERY fact you discover. Categories: professional, education, social, contact, news, personality, interests, company, other",
        "parameters": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "enum": [
                        "professional",
                        "education",
                        "social",
                        "contact",
                        "news",
                        "personality",
                        "interests",
                        "company",
                        "social_emotion",
                        "other",
                    ],
                    "description": "The category of knowledge",
                },
                "key": {
                    "type": "string",
                    "description": "A short key/label for this fact (e.g., 'current_role', 'linkedin_url', 'disc_type')",
                },
                "value": {
                    "type": "string",
                    "description": "The actual fact/value to store",
                },
                "confidence": {
                    "type": "number",
                    "description": "Confidence score 0.0-1.0 (0.9+ for official sources, 0.7-0.9 for reliable secondary, 0.5-0.7 for inferred)",
                },
                "source_url": {
                    "type": "string",
                    "description": "The URL where this information was found (optional)",
                },
            },
            "required": ["category", "key", "value", "confidence"],
        },
    },
]


class ResearchOrchestrator:
    """
    Orchestrates multi-agent research on a lead.

    Usage:
        orchestrator = ResearchOrchestrator()
        async for event in orchestrator.research("John Smith", "Acme Corp"):
            print(event)  # Stream events to frontend

        report = orchestrator.get_report()  # Get final structured report
    """

    GEMINI_URL = (
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    )

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or getattr(settings, "GEMINI_API_KEY", None)
        self.knowledge_base = KnowledgeBase()
        self.plan: Optional[ResearchPlan] = None
        self._cache = get_cache()
        self.identity_card: Optional[IdentityCard] = None
        self._quarantine_log: List[Dict[str, Any]] = []
        self.social_emotion_context: Optional[Dict[str, Any]] = None

    async def research(
        self,
        name: str,
        company: Optional[str] = None,
        email: Optional[str] = None,
        linkedin_url: Optional[str] = None,
        mode: str = "light",
        job_title: Optional[str] = None,
        website: Optional[str] = None,
        social_emotion_context: Optional[Dict[str, Any]] = None,
    ) -> AsyncGenerator[ResearchEvent, None]:
        """
        Execute research on a lead, yielding events for streaming.

        Args:
            name: Lead's full name
            company: Company name (optional)
            email: Email address (optional)
            linkedin_url: LinkedIn URL (optional)
            mode: "light" (fast, 2 agents) or "deep" (comprehensive, 4 agents)
            job_title: Lead's job title (optional)

        Yields:
            ResearchEvent objects for SSE streaming
        """
        context = self._build_context(company, email, linkedin_url, website)
        self.social_emotion_context = social_emotion_context

        # Build identity card once per research run
        self.identity_card = build_identity_card(
            name=name,
            company=company,
            email=email,
            linkedin_url=linkedin_url,
            job_title=job_title,
            website=website,
        )

        # Step 0: Seed knowledge base with known lead data
        self._seed_knowledge_base(
            linkedin_url=linkedin_url,
            company=company,
            email=email,
            job_title=job_title,
        )

        # Step 1: Build hardcoded plan (skip Gemini orchestrator call)
        yield ResearchEvent("plan_start", message="Creating research plan...")

        self.plan = self._build_plan(mode=mode)

        if self.social_emotion_context:
            self.plan.agents.insert(
                0,
                AgentTask(
                    name="social_sentiment_agent",
                    focus="Inject social emotion and fused OCEAN hints into knowledge base",
                    prompt="Inject precomputed social emotion knowledge",
                    depends_on=[],
                ),
            )

        for agent in self.plan.agents:
            logger.info(f"Plan agent: {agent.name}, depends_on: {agent.depends_on}")

        yield ResearchEvent(
            "plan",
            message=self.plan.summary,
            data={
                "agents": [
                    {"name": a.name, "focus": a.focus, "depends_on": a.depends_on}
                    for a in self.plan.agents
                ],
                "mode": mode,
                "research_path": getattr(self.identity_card, "research_path", None),
            },
        )

        # Step 2: Execute agents in parallel where possible
        async for event in self._execute_agents_parallel(name, context, mode):
            yield event

        # Step 3: Complete
        yield ResearchEvent(
            "complete",
            message="Research complete",
            data={"entries": len(self.knowledge_base)},
        )

    def _build_context(
        self,
        company: Optional[str],
        email: Optional[str],
        linkedin_url: Optional[str],
        website: Optional[str],
    ) -> str:
        """Build context string from provided info"""
        parts = []
        if company:
            parts.append(f"Company: {company}")
        if email:
            parts.append(f"Email: {email}")
        if linkedin_url:
            parts.append(f"LinkedIn: {linkedin_url}")
        if website:
            parts.append(f"Website: {website}")
        return "\n".join(parts)

    def _seed_knowledge_base(
        self,
        linkedin_url: Optional[str] = None,
        company: Optional[str] = None,
        email: Optional[str] = None,
        job_title: Optional[str] = None,
    ) -> None:
        """Pre-populate knowledge base with known lead data to avoid redundant searches."""
        if linkedin_url:
            logger.info(f"Seeding knowledge: social/linkedin_url = {linkedin_url}")
            self.knowledge_base.add_simple(
                category="social",
                key="linkedin_url",
                value=linkedin_url,
                confidence=0.95,
                source_type="user",
                agent="seed",
            )

        if company:
            logger.info(f"Seeding knowledge: professional/current_company = {company}")
            self.knowledge_base.add_simple(
                category="professional",
                key="current_company",
                value=company,
                confidence=0.9,
                source_type="user",
                agent="seed",
            )

        if email:
            logger.info(f"Seeding knowledge: contact/email = {email}")
            self.knowledge_base.add_simple(
                category="contact",
                key="email",
                value=email,
                confidence=0.95,
                source_type="user",
                agent="seed",
            )
            # Extract domain for company inference
            domain = email.split("@")[-1] if "@" in email else None
            if domain and domain not in ("gmail.com", "yahoo.com", "hotmail.com", "outlook.com"):
                self.knowledge_base.add_simple(
                    category="company",
                    key="domain",
                    value=domain,
                    confidence=0.8,
                    source_type="user",
                    agent="seed",
                )

        if job_title:
            logger.info(f"Seeding knowledge: professional/current_role = {job_title}")
            self.knowledge_base.add_simple(
                category="professional",
                key="current_role",
                value=job_title,
                confidence=0.9,
                source_type="user",
                agent="seed",
            )

    def _build_plan(self, mode: str) -> ResearchPlan:
        """Build a hardcoded research plan based on mode and research path."""
        research_path = getattr(self.identity_card, "research_path", "B")

        agents: List[AgentTask] = []
        summary: str

        if research_path == "A":
            # Path A: LinkedIn already known, no discovery step.
            if mode == "deep":
                agents = [
                    AgentTask(
                        name="career_agent",
                        focus="Career history, achievements, company context",
                        prompt="Research career and professional background",
                        depends_on=[],
                    ),
                    AgentTask(
                        name="personality_agent",
                        focus="Communication style, DISC type, social presence",
                        prompt="Analyze personality and communication patterns",
                        depends_on=[],
                    ),
                    AgentTask(
                        name="news_agent",
                        focus="Recent news, publications, speaking engagements",
                        prompt="Find recent news and public presence",
                        depends_on=[],
                    ),
                    AgentTask(
                        name="synthesis_agent",
                        focus="Compile findings into actionable scouting report",
                        prompt="Synthesize all research into final report",
                        depends_on=["career_agent", "personality_agent", "news_agent"],
                    ),
                ]
                summary = (
                    "Path A (LinkedIn known), deep mode: career + personality + news agents "
                    "in parallel, then synthesis"
                )
            else:
                agents = [
                    AgentTask(
                        name="career_agent",
                        focus="Career history, company, LinkedIn profile",
                        prompt="Research career and professional background",
                        depends_on=[],
                    ),
                    AgentTask(
                        name="synthesis_agent",
                        focus="Compile findings into scouting report with inferred DISC",
                        prompt="Synthesize research into final report",
                        depends_on=["career_agent"],
                    ),
                ]
                summary = "Path A (LinkedIn known), light mode: career agent then synthesis"
        else:
            # Path B: No confirmed LinkedIn, run discovery first.
            if mode == "deep":
                agents = [
                    AgentTask(
                        name="linkedin_discovery_agent",
                        focus="Find and verify the correct LinkedIn profile for the lead",
                        prompt="Discover the correct LinkedIn URL for this lead",
                        depends_on=[],
                    ),
                    AgentTask(
                        name="career_agent",
                        focus="Career history, achievements, company context",
                        prompt="Research career and professional background",
                        depends_on=["linkedin_discovery_agent"],
                    ),
                    AgentTask(
                        name="personality_agent",
                        focus="Communication style, DISC type, social presence",
                        prompt="Analyze personality and communication patterns",
                        depends_on=["linkedin_discovery_agent"],
                    ),
                    AgentTask(
                        name="news_agent",
                        focus="Recent news, publications, speaking engagements",
                        prompt="Find recent news and public presence",
                        depends_on=["linkedin_discovery_agent"],
                    ),
                    AgentTask(
                        name="synthesis_agent",
                        focus="Compile findings into actionable scouting report",
                        prompt="Synthesize all research into final report",
                        depends_on=["career_agent", "personality_agent", "news_agent"],
                    ),
                ]
                summary = (
                    "Path B (no LinkedIn), deep mode: LinkedIn discovery, then career + "
                    "personality + news, then synthesis"
                )
            else:
                agents = [
                    AgentTask(
                        name="linkedin_discovery_agent",
                        focus="Find and verify the correct LinkedIn profile for the lead",
                        prompt="Discover the correct LinkedIn URL for this lead",
                        depends_on=[],
                    ),
                    AgentTask(
                        name="career_agent",
                        focus="Career history, company, LinkedIn profile",
                        prompt="Research career and professional background",
                        depends_on=["linkedin_discovery_agent"],
                    ),
                    AgentTask(
                        name="synthesis_agent",
                        focus="Compile findings into scouting report with inferred DISC",
                        prompt="Synthesize research into final report",
                        depends_on=["career_agent"],
                    ),
                ]
                summary = (
                    "Path B (no LinkedIn), light mode: LinkedIn discovery, then career agent, "
                    "then synthesis"
                )

        return ResearchPlan(summary=summary, agents=agents)

    async def _execute_agents_parallel(
        self, name: str, context: str, mode: str = "light"
    ) -> AsyncGenerator[ResearchEvent, None]:
        """
        Execute agents with parallel execution where dependencies allow.

        Strategy:
        1. Group agents by dependency level (0 = no deps, 1 = depends on level 0, etc)
        2. Run all agents in the same level concurrently
        3. Collect events from all parallel agents and yield them
        """
        if not self.plan:
            return

        # Build dependency levels
        completed_agents = set()
        remaining = list(self.plan.agents)

        while remaining:
            # Find agents whose dependencies are all satisfied
            ready = []
            still_waiting = []

            for agent in remaining:
                if not agent.depends_on:
                    ready.append(agent)
                elif all(dep in completed_agents for dep in agent.depends_on):
                    ready.append(agent)
                else:
                    still_waiting.append(agent)

            if not ready:
                # Deadlock - deps can't be satisfied
                logger.error(f"Dependency deadlock: {[a.name for a in still_waiting]}")
                for agent in still_waiting:
                    yield ResearchEvent(
                        "error", agent_name=agent.name, message="Dependency deadlock"
                    )
                break

            remaining = still_waiting

            # Log execution info
            logger.info(
                f"Ready agents: {[a.name for a in ready]}, Still waiting: {[a.name for a in still_waiting]}"
            )

            # Log parallel execution
            if len(ready) > 1:
                logger.info(f"Running {len(ready)} agents in parallel: {[a.name for a in ready]}")
                yield ResearchEvent(
                    "parallel_start",
                    message=f"Running {len(ready)} agents in parallel",
                    data={"agents": [a.name for a in ready]},
                )
            else:
                logger.info(f"Running single agent: {ready[0].name if ready else 'none'}")

            # Determine max steps based on mode
            agent_max_steps = (
                getattr(settings, "light_mode_max_steps", 20) if mode == "light" else MAX_STEPS
            )

            # Run ready agents in parallel
            if len(ready) == 1:
                # Single agent - run directly and yield events
                agent = ready[0]
                async for event in self._run_single_agent(agent, name, context, agent_max_steps):
                    yield event
                if agent.status == "completed":
                    completed_agents.add(agent.name)
            else:
                # Multiple agents - run in parallel
                # We use asyncio.Queue to collect events from all agents
                event_queue = asyncio.Queue()

                async def run_agent_to_queue(agent: AgentTask):
                    """Run agent and put events into queue"""
                    try:
                        async for event in self._run_single_agent(
                            agent, name, context, agent_max_steps
                        ):
                            await event_queue.put(event)
                    except Exception as e:
                        logger.error(f"Agent {agent.name} error: {e}")
                        await event_queue.put(
                            ResearchEvent("error", agent_name=agent.name, message=str(e))
                        )
                    finally:
                        # Signal this agent is done
                        await event_queue.put(("DONE", agent.name))

                # Start all agents as tasks
                tasks = [asyncio.create_task(run_agent_to_queue(agent)) for agent in ready]

                # Collect events until all agents done
                agents_done = 0
                total_agents = len(ready)

                while agents_done < total_agents:
                    item = await event_queue.get()
                    if isinstance(item, tuple) and item[0] == "DONE":
                        agents_done += 1
                        agent_name = item[1]
                        # Mark as completed
                        for agent in ready:
                            if agent.name == agent_name and agent.status == "completed":
                                completed_agents.add(agent_name)
                    else:
                        yield item

                # Wait for all tasks to complete
                await asyncio.gather(*tasks)

    async def _run_single_agent(
        self, agent: AgentTask, name: str, context: str, max_steps: int = MAX_STEPS
    ) -> AsyncGenerator[ResearchEvent, None]:
        """Run a single agent and yield events"""
        yield ResearchEvent(
            "agent_start",
            agent_name=agent.name,
            message=f"Starting {agent.focus}",
            data={"task": agent.name, "prompt": agent.prompt},
        )

        agent.status = "running"

        try:
            if agent.name == "social_sentiment_agent":
                from .social_sentiment_agent import run_social_sentiment_injection

                async for event in run_social_sentiment_injection(self):
                    yield event
                agent.status = "completed"
                return

            async for event in self._run_agent(agent, name, context, max_steps):
                yield event

            agent.status = "completed"

            # Handle LinkedIn discovery success: if the discovery agent found a usable URL,
            # promote the IdentityCard to Path A so subsequent agents can treat it as anchored.
            if agent.name == "linkedin_discovery_agent" and self.identity_card:
                linkedin_entry = self.knowledge_base.get("social", "linkedin_url")
                if linkedin_entry and linkedin_entry.value and linkedin_entry.value != "NOT_FOUND":
                    self.identity_card.promote_to_path_a(str(linkedin_entry.value))
                    logger.info(
                        "Promoted IdentityCard to Path A based on discovered LinkedIn: %s",
                        linkedin_entry.value,
                    )

            # Add agent's accumulated knowledge summary to the knowledge base for next agent
            self.knowledge_base.add_simple(
                category="other",
                key=f"agent_{agent.name}_completed",
                value=f"Agent {agent.name} completed: {agent.focus}",
                confidence=1.0,
                agent=agent.name,
            )

            yield ResearchEvent("agent_complete", agent_name=agent.name, message="Completed")

        except Exception as e:
            logger.error(f"Agent {agent.name} failed: {e}", exc_info=True)
            agent.status = "failed"
            yield ResearchEvent("error", agent_name=agent.name, message=str(e))

    async def _create_plan(self, name: str, context: str) -> ResearchPlan:
        """Create research plan using Gemini"""
        prompt = ResearchPrompts.get_orchestrator_prompt(name, context)

        response = await self._call_gemini_simple(
            system=ResearchPrompts.ORCHESTRATOR_SYSTEM, user=prompt, json_mode=True
        )

        # Parse JSON response
        try:
            data = json.loads(response)
        except json.JSONDecodeError:
            # Try to extract JSON from response
            import re

            match = re.search(r"\{[\s\S]*\}", response)
            if match:
                data = json.loads(match.group())
            else:
                raise ValueError(f"Could not parse plan JSON: {response[:200]}")

        agents = [
            AgentTask(
                name=a.get("name", f"agent_{i}"),
                focus=a.get("focus", ""),
                prompt=a.get("prompt", ""),
                depends_on=a.get("depends_on", []),
            )
            for i, a in enumerate(data.get("agents", []))
        ]

        return ResearchPlan(summary=data.get("summary", "Research plan created"), agents=agents)

    async def _run_agent(
        self, agent: AgentTask, name: str, context: str, max_steps: int = MAX_STEPS
    ) -> AsyncGenerator[ResearchEvent, None]:
        """
        Run a single research agent with function calling.

        This implements the core agent loop:
        1. Send prompt to Gemini with tool definitions
        2. If Gemini returns tool calls, execute them
        3. Send tool results back to Gemini
        4. Repeat until Gemini returns final text response or max steps reached
        """
        # Build the full agent prompt
        system_prompt = ResearchPrompts.get_agent_prompt(
            agent.name,
            name,
            knowledge_summary=self.knowledge_base.to_summary(),
            context=context,
            identity_block=self.identity_card.to_prompt_block() if self.identity_card else "",
        )

        # Initialize conversation history
        messages = [{"role": "user", "parts": [{"text": system_prompt}]}]

        step = 0
        agent_text_output = ""

        while step < max_steps:
            step += 1

            # Call Gemini with function calling enabled
            response_data = await self._call_gemini_with_tools(messages)

            # Extract the candidate response
            if not response_data.get("candidates"):
                logger.warning(f"No candidates in Gemini response: {response_data}")
                break

            candidate = response_data["candidates"][0]
            content = candidate.get("content", {})
            parts = content.get("parts", [])

            # Check finish reason
            finish_reason = candidate.get("finishReason", "")

            # Extract grounding metadata if available (Google Search grounding)
            grounding_metadata = candidate.get("groundingMetadata", {})
            if grounding_metadata:
                web_search_queries = grounding_metadata.get("webSearchQueries", [])
                grounding_chunks = grounding_metadata.get("groundingChunks", [])

                # Emit grounding search queries as pseudo tool calls for visibility
                for query in web_search_queries:
                    grounding_id = f"grounding-{uuid.uuid4().hex[:8]}"
                    yield ResearchEvent(
                        "tool_call",
                        agent_name=agent.name,
                        message=f"Google grounding search: {query}",
                        data={
                            "toolCallId": grounding_id,
                            "toolName": "search",
                            "args": {"query": query},
                            "state": "call",
                            "grounding": True,
                        },
                    )
                    yield ResearchEvent(
                        "tool_result",
                        agent_name=agent.name,
                        message="Grounding search completed",
                        data={
                            "toolCallId": grounding_id,
                            "toolName": "search",
                            "state": "result",
                            "result": f"Found {len(grounding_chunks)} grounding chunks",
                            "grounding": True,
                        },
                    )

            # Process each part in the response
            has_function_calls = False
            function_responses = []

            for part in parts:
                # Handle text response
                if "text" in part:
                    text = part["text"]
                    agent_text_output += text
                    yield ResearchEvent(
                        "text_delta",
                        agent_name=agent.name,
                        message=text[:200] + "..." if len(text) > 200 else text,
                        data={"text": text},
                    )

                # Handle function calls
                if "functionCall" in part:
                    has_function_calls = True
                    func_call = part["functionCall"]
                    func_name = func_call.get("name")
                    func_args = func_call.get("args", {})

                    # Generate a unique tool call ID
                    tool_call_id = f"{func_name}-{uuid.uuid4().hex[:8]}"

                    # Emit tool call event
                    yield ResearchEvent(
                        "tool_call",
                        agent_name=agent.name,
                        message=f"Calling {func_name}",
                        data={
                            "toolCallId": tool_call_id,
                            "toolName": func_name,
                            "args": func_args,
                            "state": "call",
                        },
                    )

                    # Execute the tool
                    result = await self._execute_tool(func_name, func_args, agent.name)

                    # Emit tool result event
                    yield ResearchEvent(
                        "tool_result",
                        agent_name=agent.name,
                        message=f"{func_name} completed",
                        data={
                            "toolCallId": tool_call_id,
                            "toolName": func_name,
                            "args": func_args,
                            "state": "result",
                            "result": (
                                result[:500]
                                if isinstance(result, str) and len(result) > 500
                                else result
                            ),
                        },
                    )

                    # Prepare function response for Gemini
                    function_responses.append(
                        {
                            "functionResponse": {
                                "name": func_name,
                                "response": {"result": result},
                            }
                        }
                    )

            # If there were function calls, add the model response and function results to history
            if has_function_calls:
                # Add the model's response (with function calls) to history
                messages.append({"role": "model", "parts": parts})

                # Add function responses
                messages.append({"role": "user", "parts": function_responses})
            else:
                # No function calls - agent is done
                break

            # Check if we should stop
            if finish_reason == "STOP" and not has_function_calls:
                break

        # Store the agent's final text output in knowledge base
        if agent_text_output:
            agent.result = agent_text_output
            self.knowledge_base.add_simple(
                category="other",
                key=f"agent_{agent.name}_output",
                value=agent_text_output[:2000],  # Truncate if too long
                confidence=0.9,
                agent=agent.name,
            )

        if step >= max_steps:
            logger.warning(f"Agent {agent.name} reached max steps ({max_steps})")

    async def _execute_tool(self, tool_name: str, args: Dict[str, Any], agent_name: str) -> str:
        """Execute a tool and return the result"""
        try:
            if tool_name == "search":
                query = args.get("query", "")
                logger.info(f"[{agent_name}] Searching: {query}")

                # Check cache first
                cached = self._cache.get(query, "search")
                if cached:
                    logger.info(f"[{agent_name}] Cache hit for search: {query}")
                    return cached

                # Execute search
                results = await search(query)

                # Format results
                if not results:
                    return "No results found."

                formatted = []
                for r in results[:10]:  # Limit to top 10
                    formatted.append(f"- {r.title}\n  URL: {r.url}\n  {r.snippet or ''}")

                result = "\n\n".join(formatted)

                # Cache the result
                self._cache.set(query, "search", result, ttl_hours=24)

                return result

            elif tool_name == "view_page":
                url = args.get("url", "")
                logger.info(f"[{agent_name}] Fetching page: {url}")

                # Check cache first
                cached = self._cache.get(url, "page")
                if cached:
                    logger.info(f"[{agent_name}] Cache hit for page: {url}")
                    return cached

                # Fetch the page
                content = await fetch_page(url)

                confirmed_linkedin = (
                    self.identity_card
                    and self.identity_card.linkedin_handle
                    and _normalize_linkedin_profile_url(url) == self.identity_card.linkedin_handle
                )

                if confirmed_linkedin:
                    lowered = content.lower() if isinstance(content, str) else ""
                    looks_failed = (
                        not content
                        or "could not be accessed" in lowered
                        or "requires login" in lowered
                        or "authwall" in lowered
                        or ("sign in" in lowered and "linkedin" in lowered)
                        or lowered.startswith("error:")
                    )
                    if looks_failed:
                        logger.warning("Confirmed LinkedIn blocked — relaxing LinkedIn-only gate")
                        self.identity_card.downgrade_to_path_b()
                        self.identity_card.linkedin_accessible = False

                if not content:
                    return "Failed to fetch page or page is empty."

                # Truncate if too long (Gemini context limits)
                if len(content) > 20000:
                    content = content[:20000] + "\n\n[Content truncated...]"

                # Cache the result
                self._cache.set(url, "page", content, ttl_hours=24)

                return content

            elif tool_name == "add_knowledge":
                category = args.get("category", "other")
                key = args.get("key", "unknown")
                value = args.get("value", "")
                confidence = float(args.get("confidence", 0.5))
                source_url = args.get("source_url")

                # `value` comes from model tool calls and isn't guaranteed to be sliceable/string.
                # Use string coercion strictly for logging/quarantine previews.
                value_str = "" if value is None else str(value)
                logger.info(
                    f"[{agent_name}] Adding knowledge: {category}/{key} = {value_str[:50]}..."
                )

                gate_note: Optional[str] = None
                if self.identity_card:
                    gate_result: GateResult = check_identity(
                        card=self.identity_card,
                        category=category,
                        key=key,
                        # Identity gate must not crash on non-string values.
                        value=value_str,
                        confidence=confidence,
                        source_url=source_url,
                        agent_name=agent_name,
                    )

                    if gate_result.action == "block":
                        logger.warning(
                            "[%s] BLOCKED by identity gate: %s/%s from %s (%s)",
                            agent_name,
                            category,
                            key,
                            source_url,
                            gate_result.reason,
                        )
                        self._quarantine_log.append(
                            {
                                "agent": agent_name,
                                "category": category,
                                "key": key,
                                "value_preview": value_str[:200],
                                "source_url": source_url,
                                "reason": gate_result.reason,
                                "timestamp": datetime.utcnow().isoformat(),
                            }
                        )
                        return "BLOCKED: this fact does not match the lead's identity anchors."

                    if gate_result.action == "downgrade":
                        old_conf = confidence
                        confidence = max(0.3, confidence - gate_result.confidence_penalty)
                        gate_note = gate_result.reason
                        logger.info(
                            "[%s] Identity gate downgrade for %s/%s: %.2f -> %.2f (%s)",
                            agent_name,
                            category,
                            key,
                            old_conf,
                            confidence,
                            gate_result.reason,
                        )
                    else:
                        gate_note = None

                # Add to knowledge base (possibly downgraded, with gate_note)
                self.knowledge_base.add_simple(
                    category=category,
                    key=key,
                    value=value,
                    confidence=confidence,
                    source_url=source_url,
                    agent=agent_name,
                    gate_note=gate_note,
                )

                return f"Stored: {category}/{key}"

            else:
                return f"Unknown tool: {tool_name}"

        except Exception as e:
            logger.error(f"Tool execution error ({tool_name}): {e}", exc_info=True)
            return f"Error executing {tool_name}: {str(e)}"

    async def _call_gemini_with_tools(self, messages: List[Dict], max_retries: int = 3) -> Dict:
        """Call Gemini API with function calling enabled and retry logic"""
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY not configured")

        url = f"{self.GEMINI_URL}?key={self.api_key}"

        payload = {
            "contents": messages,
            "tools": [{"functionDeclarations": TOOL_DEFINITIONS}],
            "generationConfig": {
                "temperature": 0.7,
                "maxOutputTokens": 8192,
            },
            "toolConfig": {"functionCallingConfig": {"mode": "AUTO"}},
        }

        for attempt in range(max_retries):
            try:
                async with httpx.AsyncClient(timeout=120.0) as client:
                    response = await client.post(url, json=payload)

                    if response.status_code == 429:
                        # Rate limited - wait and retry
                        wait_time = (2**attempt) * 5  # 5s, 10s, 20s
                        logger.warning(
                            f"Rate limited, waiting {wait_time}s before retry {attempt + 1}/{max_retries}"
                        )
                        await asyncio.sleep(wait_time)
                        continue

                    response.raise_for_status()
                    return response.json()
            except httpx.HTTPStatusError as e:
                if e.response.status_code == 429 and attempt < max_retries - 1:
                    wait_time = (2**attempt) * 5
                    logger.warning(
                        f"Rate limited, waiting {wait_time}s before retry {attempt + 1}/{max_retries}"
                    )
                    await asyncio.sleep(wait_time)
                    continue
                raise

        raise Exception("Max retries exceeded for Gemini API call")

    async def _call_gemini_simple(self, system: str, user: str, json_mode: bool = False) -> str:
        """Call Gemini API without function calling (for orchestrator)"""
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY not configured")

        url = f"{self.GEMINI_URL}?key={self.api_key}"

        payload = {
            "contents": [{"role": "user", "parts": [{"text": f"{system}\n\n{user}"}]}],
            "generationConfig": {
                "temperature": 0.7,
                "maxOutputTokens": 4096,
            },
        }

        if json_mode:
            payload["generationConfig"]["responseMimeType"] = "application/json"

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            data = response.json()

        # Extract text from response
        try:
            return data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError):
            raise ValueError(f"Unexpected Gemini response: {data}")

    def get_report(self) -> Dict[str, Any]:
        """Get the final structured scouting report"""
        report = self.knowledge_base.to_structured_report()

        return report

    def get_quarantine_log(self) -> List[Dict[str, Any]]:
        """Return facts blocked by the identity gate."""
        return list(self._quarantine_log)

    def get_knowledge_base(self) -> KnowledgeBase:
        """Get the knowledge base"""
        return self.knowledge_base
