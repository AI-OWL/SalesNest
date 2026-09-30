"""
Curated product help knowledge base (global, not tenant-specific).

Retrieved by lightweight lexical scoring for low latency (no vector round-trip).
Tenant RAG (Company Information + org facts) is layered on top in context_builder.
"""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class HelpArticle:
    id: str
    title: str
    audience: str  # all | admin | salesrep
    path_hints: tuple[str, ...]
    body: str
    keywords: tuple[str, ...]


ARTICLES: tuple[HelpArticle, ...] = (
    HelpArticle(
        id="invite-team",
        title="Invite teammates",
        audience="admin",
        path_hints=("/team/invite", "/team"),
        keywords=("invite", "invitation", "add user", "add rep", "team member"),
        body=(
            "Admins invite teammates from Team → Invite. "
            "Choose role (admin or salesrep), send the invite, and the person joins via the email link. "
            "Pending invites appear on the Team page until accepted."
        ),
    ),
    HelpArticle(
        id="assign-course",
        title="Assign a Hatch course",
        audience="admin",
        path_hints=("/library", "/team"),
        keywords=("assign", "enroll", "course", "hatch", "library", "draft"),
        body=(
            "Open Library, select a course (draft or published), and use Assign. "
            "You can also assign from the Team page for a specific rep. "
            "Archived courses cannot be assigned. "
            "After assign, the rep sees the course under Home → Programs."
        ),
    ),
    HelpArticle(
        id="find-courses-rep",
        title="Find your assigned courses",
        audience="salesrep",
        path_hints=("/home/programs", "/home", "/library"),
        keywords=("my courses", "assigned", "programs", "where is my course"),
        body=(
            "Sales reps open Home → Programs to see courses assigned by an admin. "
            "If a course is missing, ask your admin to assign it from Library or Team."
        ),
    ),
    HelpArticle(
        id="voice-practice",
        title="Start a voice practice call",
        audience="all",
        path_hints=("/training", "/hatch/learn"),
        keywords=("voice", "call", "livekit", "mic", "practice", "agent", "bot"),
        body=(
            "Allow microphone access, start Training or a Hatch module assessment, "
            "wait for the AI buyer to join, then speak normally. "
            "Hang up when finished so scoring can complete. "
            "If you see Connection failed, retry once; if it persists, create a P1 ticket."
        ),
    ),
    HelpArticle(
        id="company-dna",
        title="Company Information",
        audience="admin",
        path_hints=("/companydna", "/hatch/setup/dna"),
        keywords=("dna", "Company Information", "insights", "icp", "generate"),
        body=(
            "Company Information captures your product, ICP, objections, and competitors. "
            "Admins open Company Information to review or regenerate. "
            "DNA grounds Hatch module generation and support answers for your org only."
        ),
    ),
    HelpArticle(
        id="publish-course",
        title="Publish a draft course",
        audience="admin",
        path_hints=("/library",),
        keywords=("publish", "draft", "go live", "live course"),
        body=(
            "Open the course in Library, finish modules, then Publish / Go live. "
            "Drafts can still be assigned; publishing marks them live in the catalog."
        ),
    ),
    HelpArticle(
        id="integrations",
        title="Connect CRM or workspace apps",
        audience="admin",
        path_hints=("/settings/integrations",),
        keywords=("hubspot", "salesforce", "crm", "slack", "integrations", "connect"),
        body=(
            "Admins connect HubSpot, Salesforce, Slack, Google, or Microsoft under "
            "Settings → Integrations. OAuth tokens stay encrypted and org-scoped."
        ),
    ),
    HelpArticle(
        id="progress-admin",
        title="Monitor rep progress",
        audience="admin",
        path_hints=("/team", "/hatch/admin/progress", "/analytics"),
        keywords=(
            "progress",
            "monitoring",
            "team",
            "analytics",
            "completion",
            "salesreps",
            "sales reps",
            "status",
            "who finished",
        ),
        body=(
            "Admins can ask Nestor for live team status — roster, enrollments, and module "
            "completion for their organization. For the full UI, open Team or Analytics. "
            "Nestor answers from your tenant data; it never invents other companies' numbers."
        ),
    ),
    HelpArticle(
        id="billing-plan-admin",
        title="Pricing plan and billing",
        audience="admin",
        path_hints=("/settings", "/workspace", "/team/invite"),
        keywords=(
            "pricing",
            "plan",
            "billing",
            "subscription",
            "free",
            "pro",
            "enterprise",
            "upgrade",
            "seat",
            "seats",
            "limit",
            "salesrep limit",
            "team limit",
            "how many reps",
        ),
        body=(
            "Seat limits are per plan: free=10, pro=25, enterprise=50 team members "
            "(admins + salesreps combined; pending invites count toward the limit). "
            "Nestor can tell an admin their current plan, seat limit, seats used, and seats remaining "
            "from their tenant data. Plan changes happen in Settings / billing."
        ),
    ),
)


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]+", text.lower()) if len(t) > 2}


def retrieve_help(query: str, role: str, *, top_k: int = 4) -> list[HelpArticle]:
    q = _tokens(query)
    scored: list[tuple[float, HelpArticle]] = []
    for article in ARTICLES:
        if article.audience not in ("all", role):
            continue
        keys = _tokens(" ".join(article.keywords) + " " + article.title + " " + article.body)
        overlap = len(q & keys)
        if overlap == 0:
            continue
        scored.append((float(overlap), article))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [a for _, a in scored[:top_k]]
