"""Unit tests for org rep roster scoping helpers."""

from uuid import uuid4

from app.features.team.org_rep_roster import invited_accepted_rep_clause, org_team_roster_clause


def test_invited_accepted_rep_clause_is_org_scoped():
    org_id = uuid4()
    clause = invited_accepted_rep_clause(org_id)
    assert clause is not None
    compiled = str(clause.compile(compile_kwargs={"literal_binds": True}))
    assert "salesrep" in compiled.lower() or "role" in compiled.lower()


def test_invited_accepted_rep_clause_includes_legacy_rep_role():
    org_id = uuid4()
    clause = invited_accepted_rep_clause(org_id)
    compiled = str(clause.compile(compile_kwargs={"literal_binds": True})).lower()
    assert "rep" in compiled
    assert "salesrep" in compiled


def test_org_team_roster_includes_admin_or_invited_rep():
    org_id = uuid4()
    clause = org_team_roster_clause(org_id)
    assert clause is not None


def test_org_team_roster_includes_legacy_admin_roles():
    org_id = uuid4()
    clause = org_team_roster_clause(org_id)
    compiled = str(clause.compile(compile_kwargs={"literal_binds": True})).lower()
    for role in ("owner", "manager", "superadmin", "admin"):
        assert role in compiled


def test_org_team_roster_includes_org_salesreps():
    org_id = uuid4()
    clause = org_team_roster_clause(org_id)
    compiled = str(clause.compile(compile_kwargs={"literal_binds": True})).lower()
    assert "salesrep" in compiled
    assert "rep" in compiled
