# Owner portfolio

Three-tier tenancy: **group owner → dealership admin → learner**.

- Owner `profiles.role = owner` on the group org. `X-SalesNest-Unit-Id` (and `active_unit_id`) selects a child dealership so existing admin APIs stay store-scoped.
- Dealership admin stays on one `organization_id`. They cannot call `/api/owner/*`.
- Apply `migrations/owner_multi_dealership.sql`.
