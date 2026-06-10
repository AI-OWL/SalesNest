"""
Decoupled core business logic between API routes and data models.

Key services:
  - ``token_service``       — OAuth token encrypt/decrypt
  - ``notification_service`` — admin inbox and alert fan-out
  - ``lms_service``         — Hatch course/module sync helpers
"""
