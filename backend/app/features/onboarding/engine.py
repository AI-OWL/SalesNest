"""
OnboardingEngine - Business logic for onboarding branching system
"""

import logging
import secrets
import uuid
from datetime import datetime, timedelta

from app.database import get_db_session
from app.models.company_dna import CompanyDna
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation

from app.features.user.industry_resolution import resolve_industry_to_context

from .constants import INVITATION_EXPIRY_DAYS, VALID_ONBOARDING_PATHS
from .schemas import (
    CompleteIndividualOnboardingPayload,
    CompleteOnboardingPayload,
    CompleteTeamOnboardingPayload,
    SendInvitationsPayload,
)

logger = logging.getLogger(__name__)


class OnboardingEngine:
    def get_status(self, user_id: str) -> dict:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")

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

            # Map path to account type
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
            if not profile:
                profile = Profile(id=user_id)
                db.add(profile)
                db.flush()

            if profile.onboarding_completed:
                raise ValueError("Onboarding already completed")

            # Create Organization record for individual users so seller context
            # pipeline works uniformly across individual and team accounts
            raw_ind = ", ".join(payload.industries) if payload.industries else ""
            ind_id, ind_label = resolve_industry_to_context(raw_ind)

            organization = Organization(
                id=uuid.uuid4(),
                name=f"{profile.full_name or 'Individual'}'s Organization",
                industry=ind_label or (payload.industries[0] if payload.industries else None),
                what_selling=payload.what_selling,
            )
            if payload.company_website:
                organization.settings = {"company_website": payload.company_website}
            db.add(organization)
            db.flush()

            profile.organization_id = organization.id
            profile.onboarding_path = "individual"
            profile.account_type = "individual"
            profile.role = "manager" if payload.role_type == "manager" else "salesrep"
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

            # Queue background enrichment if website URL provided
            if payload.company_website:
                self._queue_website_enrichment(
                    organization.id, payload.company_website, payload.who_you_sell_to
                )

            return {
                "success": True,
                "onboarding_completed": True,
                "account_type": "individual",
                "onboarding_path": "individual",
                "redirect_to": "/onboarding/individual/first-action",
            }

    def complete_team(self, user_id: str, payload: CompleteTeamOnboardingPayload) -> dict:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                profile = Profile(id=user_id)
                db.add(profile)
                db.flush()

            if profile.onboarding_completed:
                raise ValueError("Onboarding already completed")

            team_ind_id, team_ind_label = resolve_industry_to_context(payload.industry)

            # Create organization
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
            )
            db.add(organization)
            db.flush()

            # Update profile
            profile.organization_id = organization.id
            profile.role = "owner"
            profile.onboarding_path = "team"
            profile.account_type = "team"
            profile.onboarding_completed = True
            profile.onboarding_data = {
                "team_size": payload.team_size,
                "connection_method": payload.connection_method,
                "hatch_enabled": payload.hatch_enabled,
                "industry_context": team_ind_id,
                "industry_label": team_ind_label,
                "industry_locked": True,
            }
            db.flush()

            redirect_to = "/hatch/admin" if payload.hatch_enabled else "/home"

            return {
                "success": True,
                "onboarding_completed": True,
                "account_type": "team",
                "onboarding_path": "team",
                "organization_id": str(organization.id),
                "redirect_to": redirect_to,
            }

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
            profile.role = "owner"
            profile.onboarding_completed = True
            db.flush()

            return {"success": True}

    def _queue_website_enrichment(
        self, organization_id: uuid.UUID, website_url: str, who_you_sell_to: str
    ) -> None:
        """Queue a background AI enrichment job for the provided website URL.

        Runs asynchronously — the user can start practicing immediately.
        Creates/updates a CompanyDna record with enriched data.
        """
        import asyncio
        import threading

        def _run_enrichment():
            try:
                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                loop.run_until_complete(
                    self._enrich_from_website(organization_id, website_url, who_you_sell_to)
                )
            except Exception as e:
                logger.error(f"Background website enrichment failed: {e}")
            finally:
                loop.close()

        thread = threading.Thread(target=_run_enrichment, daemon=True)
        thread.start()
        logger.info(f"Queued website enrichment for org {organization_id}: {website_url}")

    async def _enrich_from_website(
        self, organization_id: uuid.UUID, website_url: str, who_you_sell_to: str
    ) -> None:
        """Fetch website content and use LLM to extract seller context."""
        import json

        import httpx

        from app.config import settings
        from app.models.company_dna import CompanyDna

        # Normalize URL
        url = website_url.strip()
        if not url.startswith("http"):
            url = f"https://{url}"

        # Fetch website content
        page_text = ""
        try:
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
                resp = await client.get(url, headers={"User-Agent": "SalesNest/1.0"})
                resp.raise_for_status()
                from bs4 import BeautifulSoup

                soup = BeautifulSoup(resp.text, "html.parser")
                for tag in soup(["script", "style", "nav", "footer", "header"]):
                    tag.decompose()
                page_text = soup.get_text(separator=" ", strip=True)[:4000]
        except Exception as e:
            logger.warning(f"Failed to fetch website {url}: {e}")
            page_text = f"(Could not fetch website: {url})"

        # Use LLM to extract structured seller context
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-5-mini-2025-08-07",
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Extract company information from the website content. "
                                    "Return JSON with keys: company_name (string), company_description (string, "
                                    "2-3 sentences), product_description (string, what they sell), "
                                    "icp_description (string, ideal customer profile), "
                                    "prospect_roles (array of target buyer job titles), "
                                    "common_objections (array of 3-5 likely sales objections buyers would have)"
                                ),
                            },
                            {
                                "role": "user",
                                "content": (
                                    f"Website content:\n{page_text}\n\n"
                                    f"They sell to: {who_you_sell_to}"
                                ),
                            },
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                        "temperature": 0.3,
                    },
                )
                response.raise_for_status()
                data = response.json()
                enriched = json.loads(data["choices"][0]["message"]["content"])
        except Exception as e:
            logger.error(f"LLM enrichment failed for org {organization_id}: {e}")
            return

        # Save to CompanyDna
        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not dna:
                dna = CompanyDna(organization_id=organization_id)
                db.add(dna)

            dna.company_name = enriched.get("company_name", "")
            dna.company_description = enriched.get("company_description", "")
            dna.company_website = website_url
            dna.icp_description = enriched.get("icp_description", who_you_sell_to)
            dna.prospect_roles = enriched.get("prospect_roles", [])
            dna.ai_generated_objections = enriched.get("common_objections", [])
            dna.ai_insights = {
                "enrichment_source": "website",
                "enriched_at": str(datetime.utcnow()),
            }
            db.flush()

        logger.info(f"Website enrichment complete for org {organization_id}")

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
                # Check for existing pending invitation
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

            # Accept invitation
            invitation.status = "accepted"
            invitation.accepted_at = datetime.utcnow()
            invitation.accepted_by_id = profile.id

            # Update profile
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
