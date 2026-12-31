"""Create Training Hub scenarios and assign them to org reps."""

from __future__ import annotations

import logging
from typing import List, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.features.auth.role_model import LEGACY_REP_ROLES
from app.features.company_dna.dna_generation_context import get_wire_for_org
from app.features.company_dna.schemas import CompanyDnaWire
from app.features.playground.hub_classifier import ADMIN_ASSIGNED_TAG
from app.features.playground.schemas import PlaygroundConfirmedScenario, PlaygroundScenarioResponse
from app.models.personas import Persona
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.voice.training_call_type import CALL_TYPES

from .assigned_scenario_schemas import (
    AssignedScenarioAssignee,
    AssignedScenarioListResponse,
    AssignedScenarioRow,
    ScenarioPracticeMember,
    ScenarioPracticeStatusResponse,
    TrainingScenarioStartersResponse,
)


def _brief_dict(scenario: PlaygroundScenario) -> dict:
    raw = scenario.brief if isinstance(getattr(scenario, "brief", None), dict) else {}
    return raw


def _brief_fields(scenario: PlaygroundScenario) -> tuple[Optional[str], Optional[str]]:
    brief = _brief_dict(scenario)
    opening_line = str(brief.get("opening_line") or "").strip() or None
    situation_brief = str(brief.get("situation_brief") or "").strip() or None
    if not situation_brief and scenario.description:
        situation_brief = str(scenario.description).strip() or None
    return opening_line, situation_brief


def _persona_payload_from_confirmed(
    confirmed: PlaygroundConfirmedScenario,
    practice_prompt: str,
    hub_id: str,
) -> dict:
    """Build persona from user-reviewed fields — never re-run LLM generation on save."""
    from app.features.playground.service import _coerce_custom_persona_payload

    background_parts: list[str] = []
    if confirmed.background and confirmed.background.strip():
        background_parts.append(confirmed.background.strip())
    if confirmed.situation_brief and confirmed.situation_brief.strip():
        background_parts.append(confirmed.situation_brief.strip())
    if confirmed.description and confirmed.description.strip():
        desc = confirmed.description.strip()
        if desc not in background_parts:
            background_parts.append(desc)
    if confirmed.user_notes and confirmed.user_notes.strip():
        background_parts.append(f"Rep notes: {confirmed.user_notes.strip()}")
    if confirmed.opening_line and confirmed.opening_line.strip():
        background_parts.append(f'Typical opening: "{confirmed.opening_line.strip()}"')

    merged_background = "\n\n".join(background_parts)[:8000] if background_parts else None

    return _coerce_custom_persona_payload(
        {
            "name": confirmed.persona_name,
            "disc_type": confirmed.persona_disc_type,
            "industry": confirmed.industry,
            "gender": confirmed.gender,
            "tone": confirmed.tone,
            "background": merged_background,
            "objection_patterns": confirmed.objection_patterns or [],
            "system_prompt": confirmed.system_prompt,
        },
        practice_prompt,
        hub_id,
    )


def _row_from_orm(
    scenario: PlaygroundScenario,
    assignees: list[AssignedScenarioAssignee],
) -> AssignedScenarioRow:
    persona = scenario.persona
    brief = _brief_dict(scenario)
    objections = []
    if persona and persona.objection_patterns:
        objections = [str(x) for x in persona.objection_patterns if str(x).strip()]
    return AssignedScenarioRow(
        id=scenario.id,
        title=scenario.title,
        description=scenario.description,
        difficulty=scenario.difficulty,
        persona_name=persona.name if persona else "Unknown",
        is_active=bool(scenario.is_active),
        created_at=scenario.created_at,
        assignees=assignees,
        persona_disc_type=persona.disc_type if persona else None,
        persona_industry=persona.industry if persona else None,
        persona_tone=persona.tone if persona else None,
        persona_gender=persona.gender if persona else None,
        background=persona.background if persona else None,
        objection_patterns=objections,
        opening_line=(str(brief.get("opening_line") or "").strip() or None),
        situation_brief=(str(brief.get("situation_brief") or "").strip() or None),
        practice_prompt=(str(brief.get("practice_prompt") or "").strip() or None),
        user_notes=(str(brief.get("user_notes") or "").strip() or None),
        generated_from=(str(brief.get("huddle_key") or "").split(":")[0] or None),
        call_type=brief.get("call_type") or None,
        source_scenario_id=brief.get("source_scenario_id") or None,
    )


def _typed_copy(
    db, scenario: PlaygroundScenario, call_type: Optional[str], create: bool = False
) -> Optional[PlaygroundScenario]:
    """The scenario reps practice when this one is assigned as `call_type`.

    Each (scenario, call type) pair gets its own copy, so the original stays general and
    completions count per call type. None when the copy doesn't exist and `create` is off.
    """
    brief = _brief_dict(scenario)
    if not call_type or brief.get("call_type") == call_type or "admin-bot" in (scenario.tags or []):
        return scenario
    if create:
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
            {"k": f"typed-scenario:{scenario.id}:{call_type}"},
        )
    found = (
        db.query(PlaygroundScenario)
        .options(joinedload(PlaygroundScenario.persona))
        .filter(
            PlaygroundScenario.organization_id == scenario.organization_id,
            PlaygroundScenario.is_active.is_(True),
            PlaygroundScenario.brief["source_scenario_id"].astext == str(scenario.id),
            PlaygroundScenario.brief["call_type"].astext == call_type,
        )
        .first()
    )
    if found or not create:
        return found
    label = CALL_TYPES[call_type][0]
    copy = PlaygroundScenario(
        organization_id=scenario.organization_id,
        persona_id=scenario.persona_id,
        title=f"{label}: {scenario.title}"[:255],
        description=scenario.description,
        difficulty=scenario.difficulty,
        tags=[ADMIN_ASSIGNED_TAG, *[t for t in scenario.tags or [] if t != ADMIN_ASSIGNED_TAG]],
        brief={
            **{k: v for k, v in brief.items() if k not in ("huddle_key", "call_type_authored")},
            "call_type": call_type,
            "source_scenario_id": str(scenario.id),
        },
        sort_order=0,
        is_active=True,
    )
    db.add(copy)
    db.flush()
    copy.persona = scenario.persona
    return copy


def _decorate_assignees(
    scenario_id: UUID, assignees: list[AssignedScenarioAssignee]
) -> list[AssignedScenarioAssignee]:
    from app.features.hatch_admin.playground_completions import best_completions

    recs = best_completions([str(scenario_id)], [a.user_id for a in assignees])
    for person in assignees:
        hit = recs.get((str(scenario_id), person.user_id))
        if hit:
            person.completed = True
            person.best_score = hit[1]
    return assignees


logger = logging.getLogger(__name__)

_LEARNER_ROLES = LEGACY_REP_ROLES | frozenset({"", "manager"})


def _is_learner_role(role: Optional[str]) -> bool:
    return (role or "").strip().lower() in _LEARNER_ROLES


def _clip_chip(text: str, limit: int = 92) -> str:
    t = " ".join((text or "").split())
    if len(t) <= limit:
        return t
    return t[: limit - 1].rstrip() + "…"


def build_scenario_starter_pills(
    wire: CompanyDnaWire,
    existing_titles: Optional[List[str]] = None,
) -> List[str]:
    """Org-specific situation chips from Company Information + existing assigned titles."""
    out: List[str] = []
    seen: set[str] = set()

    def add(raw: str, *, allow_short: bool = False) -> None:
        t = _clip_chip(raw)
        key = t.lower()
        if (not allow_short and len(t) < 12) or key in seen or len(out) >= 6:
            return
        seen.add(key)
        out.append(t)

    buyer = (wire.icp.buyer_role or "").strip()
    icp = (wire.icp.description or "").strip()
    company = (wire.company_name or "").strip()
    product = (wire.product_description or "").strip()
    who = buyer or (icp.split(".")[0].strip() if icp else "") or "the buyer"

    for obj in wire.objections or []:
        text = (obj.text or "").strip()
        if text:
            add(f"{who} pushing back: {text}")

    for pain in (wire.icp.pain_points or [])[:3]:
        p = str(pain).strip()
        if p:
            add(f"{who} worried about {p}")

    for comp in (wire.competitors or [])[:2]:
        name = (comp.name or "").strip()
        if name:
            add(f"Head-to-head vs {name}")

    if product:
        add(f"Pitch {company or 'our offer'} to {who}".strip())

    if wire.pricing_context:
        add(f"{who} stalling on price after a strong demo")

    for title in existing_titles or []:
        t = str(title).strip()
        if t:
            add(t, allow_short=True)

    return out[:6]


class AssignedScenarioService:
    def starters_for_org(self, organization_id: UUID) -> TrainingScenarioStartersResponse:
        wire = get_wire_for_org(organization_id)
        listed = self.list_for_org(organization_id)
        titles = [s.title for s in listed.scenarios if s.title]
        return TrainingScenarioStartersResponse(starters=build_scenario_starter_pills(wire, titles))

    def practice_status(
        self, organization_id: UUID, scenario_id: str, call_type: Optional[str] = None
    ) -> ScenarioPracticeStatusResponse:
        sid = (scenario_id or "").strip()
        if not sid:
            raise ValueError("Scenario required")
        asked = sid

        with get_db_session() as db:
            profiles = db.query(Profile).filter(Profile.organization_id == organization_id).all()
            user_ids = [p.id for p in profiles if _is_learner_role(p.role)]
            assigned_user_ids: List[UUID] = []
            try:
                scenario_uuid = UUID(sid)
            except ValueError:
                scenario_uuid = None
            if scenario_uuid is not None and call_type:
                source = db.get(PlaygroundScenario, scenario_uuid)
                if source and source.organization_id == organization_id:
                    typed = _typed_copy(db, source, call_type)
                    scenario_uuid = typed.id if typed else None
                    sid = str(scenario_uuid or "")
            if scenario_uuid is not None:
                assigned_user_ids = [
                    a.user_id
                    for a in db.query(PlaygroundScenarioAssignment)
                    .filter(
                        PlaygroundScenarioAssignment.organization_id == organization_id,
                        PlaygroundScenarioAssignment.scenario_id == scenario_uuid,
                    )
                    .all()
                ]

        from app.features.hatch_admin.playground_completions import best_completions

        recs = best_completions([sid], user_ids) if sid else {}
        members = []
        for uid in user_ids:
            hit = recs.get((sid, uid))
            members.append(
                ScenarioPracticeMember(
                    user_id=uid,
                    completed=bool(hit),
                    best_score=hit[1] if hit else None,
                )
            )
        return ScenarioPracticeStatusResponse(
            scenario_id=asked,
            assigned_user_ids=assigned_user_ids,
            members=members,
        )

    def list_for_org(self, organization_id: UUID) -> AssignedScenarioListResponse:
        with get_db_session() as db:
            rows = (
                db.query(PlaygroundScenario)
                .options(joinedload(PlaygroundScenario.persona))
                .filter(
                    PlaygroundScenario.organization_id == organization_id,
                    PlaygroundScenario.is_active.is_(True),
                )
                .order_by(PlaygroundScenario.created_at.desc())
                .all()
            )
            assignment_rows = (
                db.query(PlaygroundScenarioAssignment.scenario_id)
                .filter(PlaygroundScenarioAssignment.organization_id == organization_id)
                .all()
            )
            assigned_ids = {r.scenario_id for r in assignment_rows}
            # Bots are managed in the admin portal; private ones stay hidden here.
            assigned = [
                s
                for s in rows
                if (s.id in assigned_ids or is_admin_assigned_row(s))
                and ("admin-bot" not in (s.tags or []) or "public-bot" in s.tags)
            ]
            if not assigned:
                return AssignedScenarioListResponse(scenarios=[])

            scenario_ids = [s.id for s in assigned]
            assignments = (
                db.query(PlaygroundScenarioAssignment)
                .filter(
                    PlaygroundScenarioAssignment.organization_id == organization_id,
                    PlaygroundScenarioAssignment.scenario_id.in_(scenario_ids),
                )
                .all()
            )
            user_ids = {a.user_id for a in assignments}
            profiles = db.query(Profile).filter(Profile.id.in_(user_ids)).all() if user_ids else []
            profile_map = {p.id: p for p in profiles}

            by_scenario: dict[UUID, list[AssignedScenarioAssignee]] = {s.id: [] for s in assigned}
            for a in assignments:
                p = profile_map.get(a.user_id)
                by_scenario.setdefault(a.scenario_id, []).append(
                    AssignedScenarioAssignee(
                        user_id=a.user_id,
                        full_name=p.full_name if p else None,
                        email=(p.email if p else None),
                    )
                )

            from app.features.hatch_admin.playground_completions import best_completions

            recs = best_completions(
                [str(s.id) for s in assigned],
                list(user_ids),
            )
            for sid, people in by_scenario.items():
                for person in people:
                    hit = recs.get((str(sid), person.user_id))
                    if hit:
                        person.completed = True
                        person.best_score = hit[1]

            from app.features.call_review.service import overdue_scenario_ids

            late = overdue_scenario_ids(db, organization_id, list(user_ids))
            out: list[AssignedScenarioRow] = []
            for s in assigned:
                row = _row_from_orm(s, by_scenario.get(s.id, []))
                row.overdue = s.id in late
                out.append(row)
            return AssignedScenarioListResponse(scenarios=out)

    def _resolve_assignees(
        self,
        db,
        organization_id: UUID,
        assignee_ids: List[UUID],
        *,
        require_at_least_one: bool = True,
    ) -> List[UUID]:
        unique = list(dict.fromkeys(assignee_ids))
        if not unique:
            if require_at_least_one:
                raise ValueError("Select at least one teammate in this organization.")
            return []
        profiles = (
            db.query(Profile)
            .filter(
                Profile.organization_id == organization_id,
                Profile.id.in_(unique),
            )
            .all()
        )
        valid = [p.id for p in profiles if _is_learner_role(p.role)]
        if not valid:
            raise ValueError("Select at least one teammate in this organization.")
        return valid

    async def create_and_assign(
        self,
        organization_id: UUID,
        admin_user_id: UUID,
        confirmed: PlaygroundConfirmedScenario,
        assignee_ids: List[UUID],
        call_type: Optional[str] = None,
    ) -> AssignedScenarioRow:
        from app.features.playground.service import PlaygroundService
        from app.voice import roleplay_guidelines as guidelines

        await guidelines.enforce(
            guidelines.load(organization_id), guidelines.confirmed_fields(confirmed)
        )
        playground = PlaygroundService()
        hub_id = playground._hub_id_from_company_dna(organization_id) or "automobile"
        practice_prompt = confirmed.practice_prompt.strip()
        user_described = (confirmed.user_notes or "").strip() or practice_prompt
        persona_data = _persona_payload_from_confirmed(confirmed, user_described, hub_id)

        description = (confirmed.description or "").strip()[:4000] or None
        situation_brief = (confirmed.situation_brief or "").strip()[:8000] or None
        tags = [ADMIN_ASSIGNED_TAG]
        if hub_id:
            tags.append(hub_id.replace("_", "-"))

        with get_db_session() as db:
            valid_ids = self._resolve_assignees(
                db, organization_id, assignee_ids, require_at_least_one=False
            )

            persona = Persona(
                name=persona_data["name"],
                industry=persona_data.get("industry", "General"),
                disc_type=persona_data.get("disc_type", "D"),
                gender=persona_data.get("gender"),
                tone=persona_data.get("tone"),
                objection_patterns=persona_data.get("objection_patterns", []),
                background=persona_data.get("background"),
                system_prompt=persona_data["system_prompt"],
            )
            db.add(persona)
            db.flush()

            scenario = PlaygroundScenario(
                organization_id=organization_id,
                persona_id=persona.id,
                title=confirmed.title[:255],
                description=description or situation_brief,
                difficulty=(confirmed.difficulty or "medium")[:20],
                tags=tags,
                brief={
                    "opening_line": (confirmed.opening_line or "")[:2000] or None,
                    "situation_brief": situation_brief,
                    "practice_prompt": practice_prompt[:8000],
                    "user_notes": (confirmed.user_notes or "")[:4000] or None,
                    **({"call_type": call_type, "call_type_authored": True} if call_type else {}),
                },
                sort_order=0,
                is_active=True,
            )
            db.add(scenario)
            db.flush()
            scenario.persona = persona

            created_assignments: list[PlaygroundScenarioAssignment] = []
            for uid in valid_ids:
                assignment = PlaygroundScenarioAssignment(
                    organization_id=organization_id,
                    scenario_id=scenario.id,
                    user_id=uid,
                    assigned_by_user_id=admin_user_id,
                )
                db.add(assignment)
                created_assignments.append(assignment)
            assignees = db.query(Profile).filter(Profile.id.in_(valid_ids)).all()
            row = _row_from_orm(
                scenario,
                [
                    AssignedScenarioAssignee(
                        user_id=p.id,
                        full_name=p.full_name,
                        email=p.email,
                    )
                    for p in assignees
                ],
            )
            db.flush()
            scenario_id = scenario.id
            scenario_title = scenario.title or "Training scenario"
            assignment_pairs = [(a.user_id, a.id) for a in created_assignments]
            db.commit()

        try:
            from app.features.work_board.service import WorkBoardService

            WorkBoardService().sync_scenario_assignment_items(
                organization_id=organization_id,
                scenario_id=scenario_id,
                scenario_title=scenario_title,
                assignments=assignment_pairs,
                assigned_by_id=admin_user_id,
            )
        except Exception:
            logger.exception(
                "Work Board scenario assignment sync failed for scenario=%s", scenario_id
            )

        return row

    def replace_assignees(
        self,
        organization_id: UUID,
        admin_user_id: UUID,
        scenario_id: UUID,
        assignee_ids: List[UUID],
        call_type: Optional[str] = None,
    ) -> AssignedScenarioRow:
        with get_db_session() as db:
            scenario = (
                db.query(PlaygroundScenario)
                .options(joinedload(PlaygroundScenario.persona))
                .filter(
                    PlaygroundScenario.id == scenario_id,
                    PlaygroundScenario.organization_id == organization_id,
                )
                .first()
            )
            if not scenario or not scenario.is_active:
                raise ValueError("Scenario not found")

            valid_ids = self._resolve_assignees(db, organization_id, assignee_ids)
            scenario = _typed_copy(db, scenario, call_type, create=True)
            scenario_id = scenario.id
            db.query(PlaygroundScenarioAssignment).filter(
                PlaygroundScenarioAssignment.scenario_id == scenario_id,
                PlaygroundScenarioAssignment.organization_id == organization_id,
            ).delete(synchronize_session=False)
            created_assignments: list[PlaygroundScenarioAssignment] = []
            for uid in valid_ids:
                assignment = PlaygroundScenarioAssignment(
                    organization_id=organization_id,
                    scenario_id=scenario_id,
                    user_id=uid,
                    assigned_by_user_id=admin_user_id,
                )
                db.add(assignment)
                created_assignments.append(assignment)
            db.flush()
            scenario_title = scenario.title or "Training scenario"
            assignment_pairs = [(a.user_id, a.id) for a in created_assignments]
            db.commit()

            assignees = db.query(Profile).filter(Profile.id.in_(valid_ids)).all()
            result = _row_from_orm(
                scenario,
                [
                    AssignedScenarioAssignee(
                        user_id=p.id,
                        full_name=p.full_name,
                        email=p.email,
                    )
                    for p in assignees
                ],
            )

        try:
            from app.features.work_board.service import WorkBoardService

            WorkBoardService().sync_scenario_assignment_items(
                organization_id=organization_id,
                scenario_id=scenario_id,
                scenario_title=scenario_title,
                assignments=assignment_pairs,
                assigned_by_id=admin_user_id,
            )
        except Exception:
            logger.exception(
                "Work Board scenario assignment sync failed for scenario=%s", scenario_id
            )

        return result

    def get_one(self, organization_id: UUID, scenario_id: UUID) -> AssignedScenarioRow:
        with get_db_session() as db:
            scenario = (
                db.query(PlaygroundScenario)
                .options(joinedload(PlaygroundScenario.persona))
                .filter(
                    PlaygroundScenario.id == scenario_id,
                    PlaygroundScenario.organization_id == organization_id,
                )
                .first()
            )
            if not scenario or not scenario.is_active:
                raise ValueError("Scenario not found")
            assignments = (
                db.query(PlaygroundScenarioAssignment)
                .filter(
                    PlaygroundScenarioAssignment.organization_id == organization_id,
                    PlaygroundScenarioAssignment.scenario_id == scenario_id,
                )
                .all()
            )
            user_ids = [a.user_id for a in assignments]
            profiles = db.query(Profile).filter(Profile.id.in_(user_ids)).all() if user_ids else []
            profile_map = {p.id: p for p in profiles}
            assignees = [
                AssignedScenarioAssignee(
                    user_id=a.user_id,
                    full_name=(
                        profile_map[a.user_id].full_name if a.user_id in profile_map else None
                    ),
                    email=profile_map[a.user_id].email if a.user_id in profile_map else None,
                )
                for a in assignments
            ]
            return _row_from_orm(scenario, _decorate_assignees(scenario_id, assignees))

    def deactivate(self, organization_id: UUID, scenario_id: UUID) -> None:
        with get_db_session() as db:
            scenario = (
                db.query(PlaygroundScenario)
                .filter(
                    PlaygroundScenario.id == scenario_id,
                    PlaygroundScenario.organization_id == organization_id,
                )
                .first()
            )
            if not scenario or not is_admin_assigned_row(scenario):
                raise ValueError("Scenario not found")
            scenario.is_active = False
            db.commit()


def is_admin_assigned_row(scenario: PlaygroundScenario) -> bool:
    tags = scenario.tags or []
    return ADMIN_ASSIGNED_TAG in [str(t).lower() for t in tags]


def assigned_cards_for_user(org_id: UUID, user_id: UUID) -> List[PlaygroundScenarioResponse]:
    """Cards the rep should see at the top of Training Hub."""
    with get_db_session() as db:
        rows = (
            db.query(PlaygroundScenario)
            .options(joinedload(PlaygroundScenario.persona))
            .join(
                PlaygroundScenarioAssignment,
                PlaygroundScenarioAssignment.scenario_id == PlaygroundScenario.id,
            )
            .filter(
                PlaygroundScenario.organization_id == org_id,
                PlaygroundScenario.is_active.is_(True),
                PlaygroundScenarioAssignment.organization_id == org_id,
                PlaygroundScenarioAssignment.user_id == user_id,
            )
            .order_by(PlaygroundScenario.created_at.desc())
            .all()
        )
        seen = {s.id for s in rows}
        public = [
            s
            for s in db.query(PlaygroundScenario)
            .options(joinedload(PlaygroundScenario.persona))
            .filter(
                PlaygroundScenario.organization_id == org_id,
                PlaygroundScenario.is_active.is_(True),
                PlaygroundScenario.tags.contains(["public-bot"]),
            )
            .order_by(PlaygroundScenario.created_at.desc())
            if s.id not in seen
        ]
        rows = rows + public
        db.expunge_all()

    out: List[PlaygroundScenarioResponse] = []
    for s in rows:
        opening_line, situation_brief = _brief_fields(s)
        out.append(
            PlaygroundScenarioResponse(
                id=str(s.id),
                title=s.title,
                description=s.description,
                difficulty=s.difficulty,
                tags=s.tags or [],
                persona_name=s.persona.name if s.persona else "Unknown",
                persona_disc_type=s.persona.disc_type if s.persona else None,
                sort_order=-1000,
                created_at=s.created_at,
                opening_line=opening_line,
                situation_brief=situation_brief,
                source="assigned" if s.id in seen else None,
            )
        )
    return out
