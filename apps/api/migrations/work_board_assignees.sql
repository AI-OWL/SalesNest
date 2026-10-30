-- Multiple assignees per Work Board item. work_board_items.assignee_id remains the
-- primary/legacy assignee (used by the per-rep course/scenario auto-generation flow);
-- this table holds any additional people an admin assigns to a ticket.
CREATE TABLE IF NOT EXISTS work_board_item_assignees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    work_board_item_id UUID NOT NULL REFERENCES work_board_items(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (work_board_item_id, profile_id)
);

CREATE INDEX idx_work_board_item_assignees_item ON work_board_item_assignees (work_board_item_id);
CREATE INDEX idx_work_board_item_assignees_profile ON work_board_item_assignees (profile_id);

-- Carry forward every existing primary assignee so old tickets keep displaying it
-- from the same place new "additional assignee" rows live.
INSERT INTO work_board_item_assignees (work_board_item_id, profile_id)
SELECT id, assignee_id FROM work_board_items
WHERE assignee_id IS NOT NULL
ON CONFLICT DO NOTHING;
