-- Align team_invitations.role with API (normalize_invite_role → salesrep).
-- Previous constraint only allowed ('rep', 'manager').

ALTER TABLE team_invitations DROP CONSTRAINT IF EXISTS chk_invitation_role;

ALTER TABLE team_invitations
  ADD CONSTRAINT chk_invitation_role
  CHECK (role IN ('rep', 'salesrep', 'manager'));
