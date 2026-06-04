# app/features/auth/dependencies.py
#
# Re-export the working get_current_user from routes.py.
# This module previously decoded JWTs manually with python-jose,
# which broke when token format/audience changed. The routes.py
# version uses Supabase admin client and supports local dev mode.

from app.features.auth.routes import get_current_user  # noqa: F401
