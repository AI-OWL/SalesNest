"""
Onboarding Constants
"""

INDIVIDUAL_TRIAL_LIMITS = {
    "max_leads": 5,
    "max_training_sessions": 10,
    "max_personas": 3,
    "scouting_reports": False,
    "hatch_access": False,
    "team_features": False,
    "crm_integrations": False,
}

VALID_ACCOUNT_TYPES = ("individual", "team", "organization")

VALID_ONBOARDING_PATHS = ("individual", "team", "organization", "owner")

VALID_INVITATION_ROLES = ("rep", "manager")

VALID_INVITATION_STATUSES = ("pending", "accepted", "expired", "cancelled")

INVITATION_EXPIRY_DAYS = 7
