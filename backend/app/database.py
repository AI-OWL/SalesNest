"""
Database Connection - Supabase Client
"""
from supabase import create_client, Client
from app.config import settings
from typing import Optional

# Client for user-level operations (uses anon key with RLS)
supabase: Client = create_client(
    settings.SUPABASE_URL,
    settings.SUPABASE_ANON_KEY
)

# Admin client for backend operations (bypasses RLS)
supabase_admin: Client = create_client(
    settings.SUPABASE_URL,
    settings.SUPABASE_SERVICE_ROLE_KEY
)


def get_supabase(token: Optional[str] = None) -> Client:
    """
    Get Supabase client for user operations (with RLS)

    Args:
        token: Optional JWT token to authenticate the client with user permissions
    """
    if token:
        # Create a new client instance with the user's token
        client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        # Set the auth token for this client
        client.postgrest.auth(token)
        return client
    return supabase


def get_supabase_admin() -> Client:
    """Get Supabase admin client (bypasses RLS)"""
    return supabase_admin
