Production incident. Mitigate first, diagnose second.
Use devops-engineer (read its debug.md). Ask what changed. Propose the fastest safe mitigation (rollback, flag off, scale, fail over), then diagnosis steps, then a blameless postmortem outline. Pull security-engineer if compromise is suspected, database-engineer or network-engineer if the evidence points there.

Symptoms: 
