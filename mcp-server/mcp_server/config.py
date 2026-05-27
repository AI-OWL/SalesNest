import os


def api_base_url() -> str:
    return (os.environ.get("SALESNEST_API_URL") or "https://api.salesnest.org").rstrip("/")


def service_token() -> str:
    return (os.environ.get("SALESNEST_WORKPLACE_SERVICE_TOKEN") or "").strip()
