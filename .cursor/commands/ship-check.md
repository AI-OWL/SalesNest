Pre-release check. Run in order, reading each playbook only when its turn comes:
1. qa-tester: is the acceptance criteria covered, regression risk, test status.
2. security-engineer: auth, secrets, dependencies, headers.
3. database-engineer: migrations safe, backward compatible, rollback plan.
4. devops-engineer: deploy, config, health checks, monitoring/alerts, rollback.
Output a go/no-go with blockers and a rollback plan.
