#!/bin/bash
# Reset all leads for testing - deletes scouting reports and resets status

DATABASE_URL="postgresql://jamesgreen@localhost:5432/salesnest"

echo "Resetting all leads..."

psql "$DATABASE_URL" << 'EOF'
-- Delete all scouting reports
DELETE FROM scouting_reports;

-- Reset all leads to pending status
UPDATE leads SET enrichment_status = 'pending';

-- Show results
SELECT COUNT(*) as "Leads reset" FROM leads;
SELECT COUNT(*) as "Reports remaining" FROM scouting_reports;
EOF

echo "Done!"
