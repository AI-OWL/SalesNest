"""
OnboardingEngine - Business logic for onboarding branching system
"""

import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from app.database import get_db_session
from app.features.auth.role_model import org_creator_role
from app.features.user.industry_resolution import resolve_industry_to_context
from app.models import CRMConnection
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation

from .constants import INVITATION_EXPIRY_DAYS, VALID_ONBOARDING_PATHS
from .schemas import (
    CompleteIndividualOnboardingPayload,
    CompleteOnboardingPayload,
    CompleteTeamOnboardingPayload,
    SendInvitationsPayload,
    TeamOnboardingDraftPayload,
)

logger = logging.getLogger(__name__)

# Placeholder org created by the DB trigger for new users before onboarding completes.
# Any CRM connections saved under this org during onboarding must be reassigned to the
# real org once complete_team creates it.
_PLACEHOLDER_ORG_ID = uuid.UUID("a0000000-0000-0000-0000-000000000001")


def _owner_target_dealership(db, profile, target_organization_id: Optional[str]):
    """Child dealership for owner DNA setup, or None."""
    from app.features.auth.role_model import is_owner_role
    from app.features.owner_portfolio.tenancy import is_unit_in_group, list_child_dealerships

    if not profile or not is_owner_role(profile.role):
        return None
    home_id = profile.organization_id
    if not home_id:
        return None
    home = db.query(Organization).filter(Organization.id == home_id).first()
    if not home:
        return None
    group_id = home.parent_id or home.id
    if home.parent_id:
        group_id = home.parent_id
    elif (home.kind or "dealership") == "group":
        group_id = home.id
    else:
        group_id = home.id

    requested = (target_organization_id or "").strip()
    unit_id = None
    if requested:
        try:
            unit_id = uuid.UUID(requested)
        except ValueError:
            unit_id = None
    if unit_id is None:
        unit_id = profile.active_unit_id
    if unit_id and is_unit_in_group(db, group_id, unit_id):
        return db.query(Organization).filter(Organization.id == unit_id).first()
    children = list_child_dealerships(db, group_id)
    if len(children) == 1:
        return children[0]
    return None


class OnboardingEngine:
    def get_status(self, user_id: str) -> dict:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            from app.features.owner_portfolio.store_dna import (
                maybe_skip_admin_onboarding_if_store_dna_complete,
            )

            maybe_skip_admin_onboarding_if_store_dna_complete(db, profile)

            return {
                "completed": bool(profile.onboarding_completed),
                "account_type": profile.account_type,
                "onboarding_path": profile.onboarding_path,
                "onboarding_data": profile.onboarding_data,
            }

    def select_path(self, user_id: str, path: str) -> dict:
        if path not in VALID_ONBOARDING_PATHS:
            raise ValueError(f"Invalid onboarding path: {path}")

        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            if profile.onboarding_completed:
                raise ValueError("Onboarding already completed")

            from app.features.auth.role_model import normalize_role

            if normalize_role(profile.role) == "salesrep":
                return {
                    "success": True,
                    "path": profile.onboarding_path or path,
                    "account_type": profile.account_type or "team",
                    "skipped": True,
                }

            account_type = "individual" if path == "individual" else "team"
            if path == "organization":
                account_type = "organization"

            profile.onboarding_path = path
            profile.account_type = account_type
            db.flush()

            return {
                "success": True,
                "path": path,
                "account_type": account_type,
            }

    def complete_individual(
        self, user_id: str, payload: CompleteIndividualOnboardingPayload
    ) -> dict:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if profile and profile.onboarding_completed:
                raise ValueError("Onboarding already completed")

            raw_ind = ", ".join(payload.industries) if payload.industries else ""
            ind_id, ind_label = resolve_industry_to_context(raw_ind)
            if profile and profile.full_name and str(profile.full_name).strip():
                display = str(profile.full_name).strip()
            else:
                display = "Individual"
            organization = Organization(
                id=uuid.uuid4(),
                name=f"{display}'s Organization",
                industry=ind_label or (payload.industries[0] if payload.industries else None),
                what_selling=payload.what_selling,
            )
            if payload.company_website:
                organization.settings = {"company_website": payload.company_website}
            db.add(organization)
            db.flush()

            if not profile:
                profile = Profile(
                    id=user_id,
                    organization_id=organization.id,
                    email="",
                    full_name="",
                )
                db.add(profile)

            profile.organization_id = organization.id
            profile.onboarding_path = "individual"
            profile.account_type = "individual"
            profile.role = "admin" if payload.role_type == "manager" else "salesrep"
            profile.onboarding_completed = True
            profile.onboarding_data = {
                "role_type": payload.role_type,
                "industries": payload.industries,
                "outreach_types": payload.outreach_types,
                "improvement_goals": payload.improvement_goals,
                "what_selling": payload.what_selling,
                "who_you_sell_to": payload.who_you_sell_to,
                "company_website": payload.company_website,
                "integrations": payload.integrations,
                "commitment_accepted": payload.commitment_accepted,
                "industry_context": ind_id,
                "industry_label": ind_label,
                "industry_locked": True,
            }
            db.flush()

            # Reassign any CRM connections saved under the placeholder org
            _reassign_placeholder_crm_connections(db, organization.id)

            return {
                "success": True,
                "onboarding_completed": True,
                "account_type": "individual",
                "onboarding_path": "individual",
                "redirect_to": "/onboarding/individual/first-action",
                "organization_id": str(organization.id),
            }

    def complete_team(self, user_id: str, payload: CompleteTeamOnboardingPayload) -> dict:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            owner_store = _owner_target_dealership(
                db, profile, getattr(payload, "target_organization_id", None)
            )
            owner_store_setup = owner_store is not None

            if profile and profile.onboarding_completed and not owner_store_setup:
                raise ValueError("Onboarding already completed")

            if profile and profile.organization_id and not owner_store_setup:
                bucket = dict(profile.onboarding_data or {})
                if bucket.get("dna_review_pending"):
                    org_id = profile.organization_id
                    return {
                        "success": True,
                        "onboarding_completed": False,
                        "account_type": profile.account_type or "team",
                        "onboarding_path": profile.onboarding_path or "team",
                        "organization_id": str(org_id),
                        "redirect_to": f"/onboarding/team/review?org={org_id}",
                    }

            team_ind_id, team_ind_label = resolve_industry_to_context(payload.industry)

            st: dict = {}
            if payload.company_website and str(payload.company_website).strip():
                st["company_website"] = str(payload.company_website).strip()

            organization: Optional[Organization] = owner_store
            reused_existing_org = owner_store_setup
            if organization is not None:
                organization.industry = team_ind_label or payload.industry or organization.industry
                organization.what_selling = payload.what_selling or organization.what_selling
                organization.team_size = payload.team_size or organization.team_size
                organization.lead_acquisition_methods = (
                    payload.lead_acquisition_methods or organization.lead_acquisition_methods
                )
                organization.connection_method = (
                    payload.connection_method or organization.connection_method
                )
                organization.team_comparison_enabled = payload.team_comparison_enabled
                organization.hatch_enabled = payload.hatch_enabled
                merged = (
                    dict(organization.settings or {})
                    if isinstance(organization.settings, dict)
                    else {}
                )
                merged.update(st)
                organization.settings = merged
                db.flush()
            elif (
                profile
                and profile.organization_id
                and profile.organization_id != _PLACEHOLDER_ORG_ID
            ):
                organization = (
                    db.query(Organization)
                    .filter(Organization.id == profile.organization_id)
                    .first()
                )
                if organization:
                    reused_existing_org = True
                    organization.name = payload.organization_name
                    organization.industry = team_ind_label or payload.industry
                    organization.what_selling = payload.what_selling
                    organization.team_size = payload.team_size
                    organization.lead_acquisition_methods = payload.lead_acquisition_methods
                    organization.connection_method = payload.connection_method
                    organization.team_comparison_enabled = payload.team_comparison_enabled
                    organization.hatch_enabled = payload.hatch_enabled
                    organization.settings = st if st else organization.settings
                    db.flush()

            if organization is None:
                organization = Organization(
                    id=uuid.uuid4(),
                    name=payload.organization_name,
                    industry=team_ind_label or payload.industry,
                    what_selling=payload.what_selling,
                    team_size=payload.team_size,
                    lead_acquisition_methods=payload.lead_acquisition_methods,
                    connection_method=payload.connection_method,
                    team_comparison_enabled=payload.team_comparison_enabled,
                    hatch_enabled=payload.hatch_enabled,
                    settings=st if st else None,
                )
                db.add(organization)
                db.flush()

            if not profile:
                profile = Profile(
                    id=user_id,
                    organization_id=organization.id,
                    email="",
                    full_name="",
                )
                db.add(profile)
            elif not reused_existing_org:
                profile.organization_id = organization.id
            if not owner_store_setup:
                profile.role = org_creator_role()
                profile.onboarding_path = "team"
                profile.account_type = "team"
                profile.onboarding_completed = False
            onboarding_blob: dict = dict(profile.onboarding_data or {}) if owner_store_setup else {}
            onboarding_blob.update(
                {
                    "team_size": payload.team_size,
                    "connection_method": payload.connection_method,
                    "hatch_enabled": payload.hatch_enabled,
                    "industry_context": team_ind_id,
                    "industry_label": team_ind_label,
                    "industry_locked": True,
                    "organization_display_name": (payload.organization_name or "").strip(),
                }
            )
            if payload.company_identity is not None:
                onboarding_blob["company_identity"] = payload.company_identity
            if payload.what_you_sell_block is not None:
                onboarding_blob["what_you_sell_block"] = payload.what_you_sell_block
            if payload.icp_block is not None:
                onboarding_blob["icp_block"] = payload.icp_block
            if payload.great_looks_block is not None:
                onboarding_blob["great_looks_block"] = payload.great_looks_block
            if payload.culture_block is not None:
                onboarding_blob["culture_block"] = payload.culture_block
            if payload.sales_team_block is not None:
                onboarding_blob["sales_team_block"] = payload.sales_team_block
            if payload.sales_process_block is not None:
                onboarding_blob["sales_process_block"] = payload.sales_process_block
            cn = (
                str(payload.onboarding_closing_notes or "").strip()
                if payload.onboarding_closing_notes
                else ""
            )
            if cn:
                onboarding_blob["onboarding_closing_notes"] = cn[:8000]
            rag_sid = (payload.rag_session_id or "").strip()
            if rag_sid:
                try:
                    from app.features.onboarding_rag import store as rag_store

                    rag_row = rag_store.get_autofill_map(rag_sid)
                    if rag_row and rag_row.get("gap_report"):
                        onboarding_blob["gap_report"] = rag_row["gap_report"]
                    onboarding_blob["rag_session_id"] = rag_sid
                    try:
                        from app.enterprise.tenant import bind_vector_session_to_org

                        bind_vector_session_to_org(rag_sid, organization.id)
                    except Exception:
                        logger.warning(
                            "RAG namespace bind skipped session=%s", rag_sid, exc_info=True
                        )
                except Exception:  # noqa: BLE001
                    logger.warning("Could not copy gap_report for session %s", rag_sid)
            profile.onboarding_data = onboarding_blob
            db.flush()

            # Reassign any CRM connections saved under the placeholder org during
            # onboarding to the real org now that complete_team has created it.
            # This happens when the user connects HubSpot/Salesforce on Screen 4
            # before complete-team runs — the OAuth callback saves the connection
            # under the placeholder org (a0000000-...) because the real org doesn't
            # exist yet. Without this fix, the connection is orphaned.
            if not reused_existing_org:
                _reassign_placeholder_crm_connections(db, organization.id)

            bootstrap_name = payload.organization_name
            bootstrap_industry = payload.industry
            bootstrap_selling = payload.what_selling
            bootstrap_identity = payload.company_identity
            bootstrap_sell = payload.what_you_sell_block
            bootstrap_icp = payload.icp_block
            bootstrap_great = payload.great_looks_block
            bootstrap_culture = payload.culture_block
            bootstrap_process = payload.sales_process_block
            bootstrap_team = payload.sales_team_block
            if rag_sid:
                try:
                    from app.features.onboarding_rag import store as rag_store
                    from app.features.onboarding_rag.apply_to_dna import enrich_complete_team_fields

                    rag_fields = (rag_store.get_autofill_map(rag_sid) or {}).get("fields")
                    enriched = enrich_complete_team_fields(
                        organization_name=payload.organization_name,
                        industry=payload.industry,
                        what_selling=payload.what_selling,
                        company_identity=payload.company_identity,
                        what_you_sell_block=payload.what_you_sell_block,
                        icp_block=payload.icp_block,
                        great_looks_block=payload.great_looks_block,
                        culture_block=payload.culture_block,
                        sales_team_block=payload.sales_team_block,
                        sales_process_block=payload.sales_process_block,
                        fields=rag_fields if isinstance(rag_fields, dict) else None,
                    )
                    bootstrap_name = enriched["organization_name"]
                    bootstrap_industry = enriched["industry"]
                    bootstrap_selling = enriched["what_selling"]
                    bootstrap_identity = enriched["company_identity"]
                    bootstrap_sell = enriched["what_you_sell_block"]
                    bootstrap_icp = enriched["icp_block"]
                    bootstrap_great = enriched["great_looks_block"]
                    bootstrap_culture = enriched["culture_block"]
                    bootstrap_process = enriched["sales_process_block"]
                    bootstrap_team = enriched["sales_team_block"]
                    closing_from_docs = str(enriched.get("onboarding_closing_notes") or "").strip()
                    if (
                        closing_from_docs
                        and not str(payload.onboarding_closing_notes or "").strip()
                    ):
                        payload.onboarding_closing_notes = closing_from_docs[:8000]
                        onboarding_blob["onboarding_closing_notes"] = closing_from_docs[:8000]
                    if bootstrap_name and bootstrap_name != payload.organization_name:
                        organization.name = str(bootstrap_name)[:255]
                        onboarding_blob["organization_display_name"] = str(bootstrap_name)[:255]
                    if bootstrap_industry:
                        organization.industry = str(bootstrap_industry)[:255]
                    if bootstrap_selling:
                        organization.what_selling = str(bootstrap_selling)
                    db.flush()
                except Exception:  # noqa: BLE001
                    logger.warning("onboarding.rag_payload_enrich_failed", exc_info=True)

            try:
                from app.features.company_dna.onboarding_bootstrap import (
                    bootstrap_company_dna_from_team_onboarding,
                )

                bootstrap_company_dna_from_team_onboarding(
                    db,
                    organization.id,
                    organization_name=bootstrap_name,
                    industry=bootstrap_industry,
                    what_selling=bootstrap_selling,
                    company_identity=bootstrap_identity,
                    what_you_sell_block=bootstrap_sell,
                    icp_block=bootstrap_icp,
                    great_looks_block=bootstrap_great,
                    culture_block=bootstrap_culture,
                    sales_process_block=bootstrap_process,
                    sales_team_block=bootstrap_team,
                    closing_notes=payload.onboarding_closing_notes,
                )
            except Exception:
                logger.warning("onboarding.bootstrap_company_dna_failed", exc_info=True)

            if rag_sid:
                try:
                    from app.features.company_dna.service import recalculate_health_scores
                    from app.features.onboarding_rag import store as rag_store
                    from app.features.onboarding_rag.apply_to_dna import (
                        attach_rag_documents_to_source_files,
                    )
                    from app.models.company_dna import CompanyDna

                    dna_row = (
                        db.query(CompanyDna)
                        .filter(CompanyDna.organization_id == organization.id)
                        .first()
                    )
                    if dna_row is not None and attach_rag_documents_to_source_files(
                        dna_row, rag_store.list_documents(rag_sid)
                    ):
                        dna_row.health_scores = recalculate_health_scores(dna_row)
                        db.flush()
                except Exception:  # noqa: BLE001
                    logger.warning("onboarding.rag_source_files_attach_failed", exc_info=True)

            try:
                from app.features.company_dna.org_display_name import (
                    resolve_organization_display_name,
                )
                from app.models.company_dna import CompanyDna

                canonical = resolve_organization_display_name(db, organization.id, org=organization)
                if canonical:
                    organization.name = canonical
                    onboarding_blob["organization_display_name"] = canonical
                    dna_row = (
                        db.query(CompanyDna)
                        .filter(CompanyDna.organization_id == organization.id)
                        .first()
                    )
                    if dna_row and canonical != (dna_row.company_name or "").strip():
                        dna_row.company_name = canonical
                    db.flush()
            except Exception:
                logger.warning("onboarding.sync_org_display_name_failed", exc_info=True)

            gap_report = onboarding_blob.get("gap_report")
            if rag_sid:
                try:
                    from app.features.onboarding_rag import store as rag_store
                    from app.features.onboarding_rag.gap_check import evaluate_gap_report

                    rag_row = rag_store.get_autofill_map(rag_sid) or {}
                    gap_report = evaluate_gap_report(
                        rag_sid,
                        rag_row.get("job_id"),
                        rag_row.get("fields") if isinstance(rag_row.get("fields"), dict) else None,
                        organization_id=str(organization.id),
                        db=db,
                    )
                    onboarding_blob["gap_report"] = gap_report
                    if isinstance(gap_report, dict):
                        dna_pct = gap_report.get("dna_pct")
                        if isinstance(dna_pct, (int, float)):
                            onboarding_blob["display_dna_pct"] = int(round(float(dna_pct)))
                    profile.onboarding_data = onboarding_blob
                    rag_store.upsert_autofill_map(
                        rag_sid,
                        job_id=rag_row.get("job_id"),
                        status=str(rag_row.get("status") or "completed"),
                        fields=dict(rag_row.get("fields") or {}),
                        generated=bool(rag_row.get("generated")),
                        gap_report=gap_report,
                    )
                    db.flush()
                except Exception:  # noqa: BLE001
                    logger.warning("onboarding.gap_report_re_eval_failed", exc_info=True)

                # Savepoint: a failed insert (e.g. migration not yet applied) must not abort
                # the org-creation transaction around it.
                try:
                    from app.features.onboarding_rag import store as rag_store
                    from app.features.onboarding_rag.field_meta import upsert_org_field_meta

                    rag_fields = (rag_store.get_autofill_map(rag_sid) or {}).get("fields")
                    if isinstance(rag_fields, dict) and rag_fields:
                        with db.begin_nested():
                            upsert_org_field_meta(
                                db, organization.id, rag_fields, rag_session_id=rag_sid
                            )
                except Exception:  # noqa: BLE001
                    logger.warning("onboarding.field_meta_copy_failed", exc_info=True)

                try:
                    from app.features.onboarding_rag.conflict_store import bind_session_to_org

                    with db.begin_nested():
                        bind_session_to_org(db, rag_sid, str(organization.id))
                except Exception:  # noqa: BLE001
                    logger.warning("onboarding.conflict_bind_failed", exc_info=True)

            if rag_sid and (profile.email or "").strip():
                try:
                    from app.features.onboarding.gap_email_delivery import set_gap_email_notify

                    set_gap_email_notify(
                        rag_sid,
                        to_email=profile.email.strip(),
                        recipient_name=(profile.full_name or "").strip(),
                        organization_id=str(organization.id),
                        organization_name=payload.organization_name,
                    )
                    if not isinstance(gap_report, dict):
                        try:
                            from app.features.onboarding_rag import store as rag_store

                            rag_row = rag_store.get_autofill_map(rag_sid)
                            if rag_row and isinstance(rag_row.get("gap_report"), dict):
                                gap_report = rag_row["gap_report"]
                                onboarding_blob["gap_report"] = gap_report
                                profile.onboarding_data = onboarding_blob
                                db.flush()
                        except Exception:  # noqa: BLE001
                            pass
                    # Email + admin review run after the response. SMTP inside this
                    # request was exceeding the load-balancer idle timeout (504).
                except Exception:  # noqa: BLE001
                    logger.warning("onboarding.gap_email_exception", exc_info=True)

            try:
                from app.features.onboarding.ops_submission_notification import (
                    queue_admin_review_without_rag,
                )

                if not rag_sid:
                    queue_admin_review_without_rag(
                        organization_id=str(organization.id),
                        organization_name=payload.organization_name,
                        admin_email=(profile.email or "").strip(),
                        admin_name=(profile.full_name or "").strip(),
                        onboarding_data=onboarding_blob,
                    )
            except Exception:  # noqa: BLE001
                logger.warning("onboarding.admin_review_queue_exception", exc_info=True)

            redirect_to = (
                f"/onboarding/owner/dna?units={organization.id}"
                if owner_store_setup
                else f"/onboarding/team/review?org={organization.id}"
            )

            return {
                "success": True,
                "onboarding_completed": bool(profile.onboarding_completed) if profile else False,
                "account_type": (profile.account_type if profile else None) or "team",
                "onboarding_path": (profile.onboarding_path if profile else None) or "team",
                "organization_id": str(organization.id),
                "redirect_to": redirect_to,
            }

    def save_team_onboarding_draft(self, user_id: str, payload: TeamOnboardingDraftPayload) -> dict:
        """Merge Block 1/2 + enrichment into profile.onboarding_data before org creation."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            bucket: dict = dict(profile.onboarding_data or {})
            team_draft: dict = dict(bucket.get("team_onboarding_draft") or {})
            if payload.company_identity is not None:
                team_draft["company_identity"] = payload.company_identity
            if payload.what_you_sell_block is not None:
                team_draft["what_you_sell_block"] = payload.what_you_sell_block
            if payload.icp_block is not None:
                team_draft["icp_block"] = payload.icp_block
            if payload.great_looks_block is not None:
                team_draft["great_looks_block"] = payload.great_looks_block
            if payload.culture_block is not None:
                team_draft["culture_block"] = payload.culture_block
            if payload.sales_team_block is not None:
                team_draft["sales_team_block"] = payload.sales_team_block
            if payload.sales_process_block is not None:
                team_draft["sales_process_block"] = payload.sales_process_block
            if payload.enrichment is not None:
                team_draft["enrichment"] = payload.enrichment
            if payload.flow_progress is not None:
                prev_fp = team_draft.get("flow_progress")
                prev_dict = dict(prev_fp) if isinstance(prev_fp, dict) else {}
                merged_fp = {**prev_dict, **payload.flow_progress}
                team_draft["flow_progress"] = merged_fp
            if payload.onboarding_closing_notes is not None:
                cn = str(payload.onboarding_closing_notes or "").strip()
                team_draft["onboarding_closing_notes"] = cn[:8000]
            if payload.upload_mode is not None:
                mode = str(payload.upload_mode).strip()
                if mode in ("single", "sections"):
                    team_draft["upload_mode"] = mode

            if payload.display_dna_pct is not None:
                prev = bucket.get("display_dna_pct")
                prev_int = int(round(float(prev))) if isinstance(prev, (int, float)) else 0
                bucket["display_dna_pct"] = max(prev_int, int(payload.display_dna_pct))
            if payload.gap_report is not None:
                bucket["gap_report"] = payload.gap_report

            team_draft["updated_at"] = datetime.now(timezone.utc).isoformat()
            bucket["team_onboarding_draft"] = team_draft
            profile.onboarding_data = bucket
            db.flush()

        return {"success": True}

    def complete_legacy(self, user_id: str, payload: CompleteOnboardingPayload) -> dict:
        """Backward-compatible legacy onboarding completion."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            organization = Organization(name=payload.organization_name)
            db.add(organization)
            db.flush()

            profile.organization_id = organization.id
            profile.role = org_creator_role()
            profile.onboarding_completed = True
            db.flush()

            return {"success": True}

    def _resolve_acknowledge_dna_pct(
        self,
        profile: Profile,
        dna: Any,
        *,
        client_pct: Optional[int] = None,
        db: Any = None,
    ) -> int:
        """Match frontend resolveDisplayDnaPct — health, gap report, RAG, and review UI."""
        from app.features.company_dna.service import recalculate_health_scores
        from app.features.onboarding_rag.gap_check import DNA_COMPLETENESS_THRESHOLD

        health = recalculate_health_scores(dna)
        health_pct = int(round(float(health.get("overall", 0) or 0)))
        stored = dna.health_scores if isinstance(dna.health_scores, dict) else {}
        if isinstance(stored.get("overall"), (int, float)):
            health_pct = max(health_pct, int(round(float(stored["overall"]))))

        bucket = dict(profile.onboarding_data or {})
        gap_pct = 0
        gap_report = bucket.get("gap_report")
        if isinstance(gap_report, dict):
            raw = gap_report.get("dna_pct")
            if isinstance(raw, (int, float)):
                gap_pct = max(gap_pct, int(round(float(raw))))
            elif gap_report.get("overall") == "complete":
                gap_pct = max(gap_pct, DNA_COMPLETENESS_THRESHOLD)

        display_raw = bucket.get("display_dna_pct")
        if isinstance(display_raw, (int, float)):
            gap_pct = max(gap_pct, int(round(float(display_raw))))

        rag_sid = str(bucket.get("rag_session_id") or "").strip()
        if rag_sid:
            try:
                from app.features.onboarding_rag.gap_check import evaluate_gap_report

                fresh = evaluate_gap_report(
                    rag_sid,
                    organization_id=(
                        str(profile.organization_id) if profile.organization_id else None
                    ),
                    db=db,
                )
                raw = fresh.get("dna_pct")
                if isinstance(raw, (int, float)):
                    gap_pct = max(gap_pct, int(round(float(raw))))
                elif fresh.get("overall") == "complete":
                    gap_pct = max(gap_pct, DNA_COMPLETENESS_THRESHOLD)
            except Exception:  # noqa: BLE001
                logger.warning("onboarding.acknowledge_gap_refresh_failed", exc_info=True)

        if bucket.get("dna_review_pending"):
            gap_pct = max(gap_pct, DNA_COMPLETENESS_THRESHOLD)

        if client_pct is not None and 0 <= client_pct <= 100:
            gap_pct = max(gap_pct, int(client_pct))

        return max(health_pct, gap_pct)

    def acknowledge_dna_review(
        self,
        user_id: str,
        *,
        client_dna_pct: Optional[int] = None,
        target_organization_id: Optional[str] = None,
        copy_to_organization_ids: Optional[list[str]] = None,
    ) -> dict:
        """Confirm DNA for a store. Person onboarding complete is separate for owners."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            owner_store = _owner_target_dealership(db, profile, target_organization_id)
            org_id = owner_store.id if owner_store is not None else profile.organization_id
            if not org_id:
                raise ValueError("Organization not found for DNA review")

            from app.models.company_dna import CompanyDna

            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
            if not dna:
                raise ValueError(
                    "Company Information not found — complete onboarding uploads first"
                )

            from app.features.onboarding_rag.gap_check import DNA_COMPLETENESS_THRESHOLD

            dna_pct = self._resolve_acknowledge_dna_pct(
                profile,
                dna,
                client_pct=client_dna_pct,
                db=db,
            )

            if dna_pct < DNA_COMPLETENESS_THRESHOLD:
                raise ValueError(
                    f"Company Information completeness is {dna_pct}% — {DNA_COMPLETENESS_THRESHOLD}% required to complete onboarding."
                )

            from app.features.owner_portfolio.store_dna import (
                copy_company_dna_to_stores,
                mark_store_dna_complete,
            )
            from app.features.owner_portfolio.tenancy import is_unit_in_group

            mark_store_dna_complete(db, org_id)

            copied: list[str] = []
            dest_ids: list[uuid.UUID] = []
            home = profile.organization_id
            group_id = home
            if home:
                home_org = db.query(Organization).filter(Organization.id == home).first()
                if home_org and home_org.parent_id:
                    group_id = home_org.parent_id
            for raw in copy_to_organization_ids or []:
                try:
                    dest = uuid.UUID(str(raw))
                except ValueError:
                    continue
                if dest == org_id:
                    continue
                if group_id and is_unit_in_group(db, group_id, dest):
                    dest_ids.append(dest)
            if dest_ids:
                copied = copy_company_dna_to_stores(db, source_org_id=org_id, dest_org_ids=dest_ids)

            bucket = dict(profile.onboarding_data or {})
            bucket["dna_review_pending"] = False
            bucket["dna_review_confirmed_at"] = datetime.now(timezone.utc).isoformat()
            bucket["display_dna_pct"] = dna_pct
            profile.onboarding_data = bucket
            if owner_store is None:
                profile.onboarding_completed = True
            db.flush()

            return {
                "success": True,
                "onboarding_completed": bool(profile.onboarding_completed),
                "newly_completed": True,
                "organization_id": str(org_id),
                "copied_organization_ids": copied,
                "redirect_to": "/owner" if owner_store is not None else "/workspace",
            }

    def skip_onboarding(self, user_id: str) -> dict:
        """Mark onboarding complete with minimal defaults so the user can enter the app."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            if profile.onboarding_completed:
                return {
                    "success": True,
                    "onboarding_completed": True,
                    "organization_id": (
                        str(profile.organization_id) if profile.organization_id else None
                    ),
                    "role": profile.role,
                    "redirect_to": "/home",
                }

            organization_id = profile.organization_id
            if not organization_id:
                organization = Organization(name="My Organization")
                db.add(organization)
                db.flush()
                organization_id = organization.id
                profile.organization_id = organization_id

            if not profile.role:
                profile.role = org_creator_role()
            if not profile.onboarding_path:
                profile.onboarding_path = "team"
            if not profile.account_type:
                profile.account_type = "team"

            bucket = dict(profile.onboarding_data or {})
            bucket["skipped"] = True
            profile.onboarding_data = bucket
            profile.onboarding_completed = True
            db.flush()

            redirect_to = "/workspace" if profile.role == "admin" else "/home"
            return {
                "success": True,
                "onboarding_completed": True,
                "organization_id": str(organization_id),
                "role": profile.role,
                "redirect_to": redirect_to,
            }

    def reset_onboarding(self, user_id: str) -> dict:
        """Reset onboarding state for a user (useful for testing)."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            profile.onboarding_completed = False
            profile.onboarding_data = None
            profile.onboarding_path = None
            profile.account_type = None
            db.flush()

            return {"success": True, "message": "Onboarding state reset"}

    def send_invitations(self, user_id: str, payload: SendInvitationsPayload) -> dict:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")
            if not profile.organization_id:
                raise ValueError("User does not belong to an organization")

            results = []
            for invite in payload.invitations:
                existing = (
                    db.query(TeamInvitation)
                    .filter(
                        TeamInvitation.organization_id == profile.organization_id,
                        TeamInvitation.email == invite.email,
                        TeamInvitation.status == "pending",
                    )
                    .first()
                )
                if existing:
                    results.append(
                        {
                            "email": invite.email,
                            "role": invite.role,
                            "status": "already_invited",
                        }
                    )
                    continue

                token = secrets.token_urlsafe(32)
                invitation = TeamInvitation(
                    organization_id=profile.organization_id,
                    invited_by_id=profile.id,
                    email=invite.email,
                    role=invite.role,
                    invite_token=token,
                    expires_at=datetime.utcnow() + timedelta(days=INVITATION_EXPIRY_DAYS),
                )
                db.add(invitation)
                results.append(
                    {
                        "email": invite.email,
                        "role": invite.role,
                        "status": "sent",
                        "invite_token": token,
                    }
                )

            db.flush()

            sent_count = sum(1 for r in results if r["status"] == "sent")
            return {
                "success": True,
                "sent": sent_count,
                "invitations": results,
            }

    def validate_invitation(self, token: str) -> dict:
        with get_db_session() as db:
            invitation = (
                db.query(TeamInvitation).filter(TeamInvitation.invite_token == token).first()
            )
            if not invitation:
                return {"valid": False, "expired": False}

            if invitation.status != "pending":
                return {"valid": False, "expired": invitation.status == "expired"}

            if invitation.expires_at < datetime.utcnow():
                invitation.status = "expired"
                db.flush()
                return {"valid": False, "expired": True}

            organization = (
                db.query(Organization).filter(Organization.id == invitation.organization_id).first()
            )

            return {
                "valid": True,
                "email": invitation.email,
                "organization_name": organization.name if organization else None,
                "role": invitation.role,
                "expired": False,
            }

    def accept_invitation(self, user_id: str, token: str) -> dict:
        with get_db_session() as db:
            invitation = (
                db.query(TeamInvitation).filter(TeamInvitation.invite_token == token).first()
            )
            if not invitation:
                raise ValueError("Invitation not found")

            if invitation.status != "pending":
                raise ValueError(f"Invitation is {invitation.status}")

            if invitation.expires_at < datetime.utcnow():
                invitation.status = "expired"
                db.flush()
                raise ValueError("Invitation has expired")

            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

            invitation.status = "accepted"
            invitation.accepted_at = datetime.utcnow()
            invitation.accepted_by_id = profile.id

            profile.organization_id = invitation.organization_id
            profile.role = invitation.role
            profile.account_type = "team"
            profile.onboarding_path = "team"
            profile.onboarding_completed = True
            db.flush()

            return {
                "success": True,
                "organization_id": str(invitation.organization_id),
                "role": invitation.role,
            }


def _reassign_placeholder_crm_connections(db, real_org_id: uuid.UUID) -> None:
    """
    Reassign CRM connections saved under the placeholder org to the real org.

    During onboarding, users can connect their CRM (HubSpot/Salesforce) on
    Screen 4 before complete_team runs. At that point their profile still points
    to the placeholder org (a0000000-...) so the OAuth callback saves the
    connection there. Once complete_team creates the real org, those connections
    must be moved over.

    Safe to call even if no placeholder connections exist.
    """
    try:
        updated = (
            db.query(CRMConnection)
            .filter(CRMConnection.organization_id == _PLACEHOLDER_ORG_ID)
            .update({"organization_id": real_org_id}, synchronize_session=False)
        )
        if updated:
            logger.info(
                f"Reassigned {updated} CRM connection(s) from placeholder org "
                f"{_PLACEHOLDER_ORG_ID} to real org {real_org_id}"
            )
    except Exception as e:
        # Non-fatal — log and continue. The admin can fix via SQL if needed.
        logger.warning(f"Could not reassign placeholder CRM connections: {e}")
