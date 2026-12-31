#!/usr/bin/env python3
"""Check GET /api/overview/kpis for a signed-in rep.

Usage (from apps/api, with the API running):

  export SALESNEST_TOKEN=<the rep's Supabase access token>
  PYTHONPATH=. python scripts/verify_rep_overview_kpis.py            # read only
  PYTHONPATH=. python scripts/verify_rep_overview_kpis.py --insert   # live update check

curl equivalent:
  curl -H "Authorization: Bearer $SALESNEST_TOKEN" "http://localhost:8000/api/overview/kpis?window=7d"

--insert writes one temporary scored session for that rep, waits for the Supabase Realtime
event, confirms the KPIs moved, and deletes the session. Use a test account.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import sys
from pathlib import Path
from uuid import UUID, uuid4

import httpx

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

FIELDS = (
    "practice_score delta_vs_prior sparkline_points weekly_completed weekly_goal weakest_skill "
    "weakest_skill_score focus_tip training_completed training_total active_course_name "
    "last_updated_at"
).split()


def fetch(api: str, token: str) -> dict:
    r = httpx.get(
        f"{api}/api/overview/kpis",
        params={"window": "7d"},
        headers={"Authorization": f"Bearer {token}"},
        timeout=30,
    )
    if r.status_code != 200:
        sys.exit(f"FAIL: HTTP {r.status_code}: {r.text[:300]}")
    body = r.json()
    missing = [f for f in FIELDS if f not in body]
    if missing:
        sys.exit(f"FAIL: response is missing {missing}")
    return body


def user_id(token: str) -> UUID:
    # Only picks whose rows to watch; the API has already verified the token.
    part = token.split(".")[1]
    return UUID(json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))["sub"])


def run_sql(*statements: tuple[str, dict]) -> None:
    from sqlalchemy import text

    from app.database import get_db_session

    with get_db_session() as db:
        for sql, params in statements:
            db.execute(text(sql), params)


def insert_session(sid: UUID, rep: UUID) -> None:
    p = {"id": sid, "rep": rep}
    run_sql(
        (
            "INSERT INTO training_sessions (id, user_id, session_type, status, started_at, "
            "completed_at, metadata, created_at, updated_at) VALUES (:id, :rep, 'voice', "
            "'completed', now() - interval '5 seconds', now() - interval '5 seconds', '{\"kpi_verification\": true}', now(), now())",
            p,
        ),
        (
            "INSERT INTO session_scores (id, session_id, overall_score, created_at, updated_at) "
            "VALUES (gen_random_uuid(), :id, 77, now(), now())",
            p,
        ),
    )


async def wait_for(ws, match, seconds: float = 20):
    async def loop():
        while True:
            msg = json.loads(await ws.recv())
            if msg.get("event") in ("phx_error", "phx_close") or (
                msg.get("event") == "system" and msg["payload"].get("status") == "error"
            ):
                sys.exit(f"FAIL: Realtime error: {msg.get('payload')}")
            if match(msg):
                return msg

    try:
        return await asyncio.wait_for(loop(), seconds)
    except asyncio.TimeoutError:
        sys.exit("FAIL: no Realtime message. Is migrations/rep_overview_kpis.sql applied?")


async def live_check(api: str, token: str, before: dict) -> None:
    import websockets

    from app.config import settings

    if not (settings.SUPABASE_URL and settings.SUPABASE_ANON_KEY):
        sys.exit("FAIL: SUPABASE_URL and SUPABASE_ANON_KEY are required for --insert")
    rep, sid = user_id(token), uuid4()
    host = settings.SUPABASE_URL.rstrip("/").replace("http", "ws", 1)
    url = f"{host}/realtime/v1/websocket?apikey={settings.SUPABASE_ANON_KEY}&vsn=1.0.0"
    changes = [
        {"event": "*", "schema": "public", "table": t, "filter": f"{c}=eq.{rep}"}
        for t, c in (("training_sessions", "user_id"), ("rep_kpi_changes", "rep_id"))
    ]
    async with websockets.connect(url) as ws:
        await ws.send(
            json.dumps(
                {
                    "topic": "realtime:verify-kpis",
                    "event": "phx_join",
                    "ref": "1",
                    "payload": {"config": {"postgres_changes": changes}, "access_token": token},
                }
            )
        )
        joined = await wait_for(ws, lambda m: m.get("event") == "phx_reply")
        if joined["payload"].get("status") != "ok":
            sys.exit(f"FAIL: couldn't subscribe: {joined['payload']}")
        await wait_for(ws, lambda m: m.get("event") == "system")
        try:
            await asyncio.to_thread(insert_session, sid, rep)
            for _ in changes:
                msg = await wait_for(ws, lambda m: m.get("event") == "postgres_changes")
                print(f"OK: Realtime event on {msg['payload']['data']['table']}")
            after = await asyncio.to_thread(fetch, api, token)
            if after["weekly_completed"] != before["weekly_completed"] + 1:
                sys.exit("FAIL: weekly_completed didn't go up by one")
            print(
                f"OK: weekly_completed {before['weekly_completed']} -> {after['weekly_completed']}"
            )
        finally:
            run_sql(
                ("DELETE FROM session_scores WHERE session_id = :id", {"id": sid}),
                ("DELETE FROM training_sessions WHERE id = :id", {"id": sid}),
            )
            print("Removed the temporary session.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify GET /api/overview/kpis")
    parser.add_argument("--api", default="http://localhost:8000")
    parser.add_argument("--insert", action="store_true", help="Also test live updates")
    args = parser.parse_args()
    token = os.environ.get("SALESNEST_TOKEN", "").strip()
    if not token:
        parser.error("Set SALESNEST_TOKEN to a rep's access token")
    api = args.api.rstrip("/")
    body = fetch(api, token)
    print(json.dumps(body, indent=2))
    if args.insert:
        asyncio.run(live_check(api, token, body))
    print("OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
