"""
CRM deal data for DNA enrichment (HubSpot and Salesforce).

Separate from the contact sync flow; pulls normalized deal history for an org
when a supported CRM is connected.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from urllib.parse import quote
from uuid import UUID

import httpx

from app.database import get_db_session
from app.features.crm.data import CRMData
from app.models import CRMConnection

logger = logging.getLogger(__name__)

HUBSPOT_BASE = "https://api.hubapi.com"
HUBSPOT_DEAL_SEARCH_URL = f"{HUBSPOT_BASE}/crm/v3/objects/deals/search"

HUBSPOT_DEAL_PROPERTIES = [
    "dealname",
    "dealstage",
    "closedate",
    "amount",
    "hs_deal_stage_probability",
    "hs_closed_lost_reason",
    "pipeline",
    "hs_lastmodifieddate",
    "notes_last_updated",
    "createdate",
    "hubspot_owner_id",
    "hs_is_closed_won",
    "hs_is_closed",
]

# Align with SalesforceProvider.API_VERSION
SF_API_VERSION = "v59.0"

HUBSPOT_PAGE_LIMIT = 100
MAX_DEALS = 500
HTTP_TIMEOUT = httpx.Timeout(30.0)
_HUBSPOT_CONCURRENCY = 12
_SF_CHUNK = 200


# --- PART 1: Deal record ----------------------------------------------------


@dataclass
class DealRecord:
    deal_id: str
    name: str
    stage: str
    outcome: str  # "won" / "lost" / "open"
    amount: Optional[float]
    close_date: Optional[str]
    lost_reason: Optional[str]
    notes: List[str] = field(default_factory=list)
    contact_title: Optional[str] = None
    days_in_pipeline: Optional[int] = None
    source: str = "hubspot"  # "hubspot" / "salesforce"
    created_date: Optional[str] = None
    owner_email: Optional[str] = None
    owner_name: Optional[str] = None
    # Custom pipelines: readable stage and true outcome, kept apart so enrichment is unchanged.
    stage_label: Optional[str] = None
    closed_outcome: Optional[str] = None


# --- Shared helpers ---------------------------------------------------------


def _parse_float_or_none(val: object) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _parse_hs_datetime_string(val: object) -> Optional[datetime]:
    """HubSpot: ms number, string ms, or ISO / date string."""
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)):
        try:
            return datetime.fromtimestamp(float(val) / 1000.0, tz=timezone.utc)
        except (OSError, OverflowError, ValueError):
            return None
    s = str(val).strip()
    if s.isdigit():
        return _parse_hs_datetime_string(int(s))
    for candidate in (s, s.replace("Z", "+00:00")):
        try:
            d = datetime.fromisoformat(candidate.replace("Z", "+00:00"))
            if d.tzinfo is None:
                d = d.replace(tzinfo=timezone.utc)
            return d
        except ValueError:
            continue
    for fmt in ("%Y-%m-%d",):
        try:
            d = datetime.strptime(s, fmt)
            return d.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return None


def _days_between_utc(
    start: Optional[datetime],
    end: Optional[datetime],
) -> Optional[int]:
    if not start or not end:
        return None
    delta = end - start
    if delta < timedelta(0):
        return 0
    return delta.days


# --- HubSpot ----------------------------------------------------------------


def _cutoff_ms_for_search(*, timeline_days: int) -> str:
    """Start of the UTC day `timeline_days` ago, HubSpot GTE (ms) string."""
    start = (datetime.now(timezone.utc) - timedelta(days=timeline_days)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    return str(int(start.timestamp() * 1000))


def _outcome_from_hubspot_stage(dealstage: str) -> str:
    s = (dealstage or "").lower()
    if "closed lost" in s or "closed-lost" in s or "closed_lost" in s or "closedlost" in s:
        return "lost"
    if "closed won" in s or "closed-won" in s or "closed_won" in s or "closedwon" in s:
        return "won"
    return "open"


def _outcome_from_salesforce_stage(stage: str) -> str:
    t = (stage or "").strip().lower()
    if t == "closed won":
        return "won"
    if t == "closed lost":
        return "lost"
    return "open"


async def _hubspot_association_ids(
    client: httpx.AsyncClient,
    headers: dict,
    from_type: str,
    object_id: str,
    to_type: str,
) -> List[str]:
    url = f"{HUBSPOT_BASE}/crm/v3/objects/{from_type}/{object_id}/associations/{to_type}"
    r = await client.get(
        url,
        headers=headers,
        params={"limit": 100},
        timeout=HTTP_TIMEOUT,
    )
    if r.status_code in (400, 401, 403, 404):
        return []
    r.raise_for_status()
    data = r.json() or {}
    out: List[str] = []
    for row in data.get("results", []) or []:
        eid = row.get("id") or row.get("toObjectId")
        if eid is not None:
            out.append(str(eid))
    return out


async def _hubspot_read_note_bodies(
    client: httpx.AsyncClient,
    headers: dict,
    note_ids: List[str],
) -> List[str]:
    if not note_ids:
        return []
    bodies: List[str] = []
    for i in range(0, len(note_ids), 100):
        part = note_ids[i : i + 100]
        r = await client.post(
            f"{HUBSPOT_BASE}/crm/v3/objects/notes/batch/read",
            headers=headers,
            json={
                "properties": ["hs_note_body", "body"],
                "inputs": [{"id": n} for n in part],
            },
            timeout=HTTP_TIMEOUT,
        )
        if r.status_code in (400, 401, 403, 404):
            continue
        r.raise_for_status()
        for item in (r.json() or {}).get("results", []) or []:
            props = item.get("properties") or {}
            text = (props.get("hs_note_body") or props.get("body") or "").strip()
            if text:
                bodies.append(text)
    return bodies


async def _hubspot_get_primary_contact_title(
    client: httpx.AsyncClient,
    headers: dict,
    deal_id: str,
) -> Optional[str]:
    cids = await _hubspot_association_ids(client, headers, "deals", deal_id, "contacts")
    if not cids:
        return None
    r = await client.get(
        f"{HUBSPOT_BASE}/crm/v3/objects/contacts/{cids[0]}",
        headers=headers,
        params={"properties": "jobtitle"},
        timeout=HTTP_TIMEOUT,
    )
    if r.status_code in (400, 401, 403, 404):
        return None
    r.raise_for_status()
    t = (r.json().get("properties") or {}).get("jobtitle")
    t = (t or "").strip() or None
    return t


async def _hubspot_enrich_deal(
    client: httpx.AsyncClient,
    headers: dict,
    deal_id: str,
) -> tuple[List[str], Optional[str]]:
    nids = await _hubspot_association_ids(client, headers, "deals", deal_id, "notes")
    nids = nids[:100]
    n_task = asyncio.create_task(_hubspot_read_note_bodies(client, headers, nids))
    t_task = asyncio.create_task(_hubspot_get_primary_contact_title(client, headers, deal_id))
    note_bodies, ctitle = await asyncio.gather(n_task, t_task)
    return (note_bodies, ctitle)


async def _hubspot_owners(client: httpx.AsyncClient, headers: dict) -> Dict[str, dict]:
    """Deal owners by id. Empty when the token lacks the owners scope."""
    try:
        r = await client.get(
            f"{HUBSPOT_BASE}/crm/v3/owners", headers=headers, params={"limit": 500}
        )
        if r.status_code != 200:
            return {}
        return {str(o.get("id")): o for o in (r.json() or {}).get("results") or []}
    except Exception as ex:
        logger.debug("HubSpot owners lookup skipped: %s", ex)
        return {}


async def _hubspot_stage_labels(client: httpx.AsyncClient, headers: dict) -> Dict[str, str]:
    """Custom pipeline stages arrive as numeric ids; map them to their labels."""
    try:
        r = await client.get(f"{HUBSPOT_BASE}/crm/v3/pipelines/deals", headers=headers)
        if r.status_code != 200:
            return {}
        return {
            str(st.get("id")): st.get("label") or ""
            for p in (r.json() or {}).get("results") or []
            for st in p.get("stages") or []
        }
    except Exception as ex:
        logger.debug("HubSpot pipeline lookup skipped: %s", ex)
        return {}


# --- PART 2: HubSpot deal puller --------------------------------------------


async def pull_hubspot_deals(
    access_token: str,
    timeline_days: int = 90,
    enrich: bool = True,
) -> List[DealRecord]:
    """
    Fetch up to 500 recent HubSpot deals: deals updated or closed in the
    `timeline_days` window (server-side OR filter), plus notes and primary
    contact job title per deal. Uses the deals search API (date filters) with
    pagination. On 403 (e.g. missing `crm.objects.deals.read` scope), returns
    an empty list.
    """
    auth = f"Bearer {access_token}"
    headers = {
        "Authorization": auth,
        "Content-Type": "application/json",
    }
    cutoff = _cutoff_ms_for_search(timeline_days=timeline_days)
    filter_groups: List[dict] = [
        {
            "filters": [
                {
                    "propertyName": "hs_lastmodifieddate",
                    "operator": "GTE",
                    "value": cutoff,
                }
            ],
        },
        {
            "filters": [
                {
                    "propertyName": "closedate",
                    "operator": "GTE",
                    "value": cutoff,
                }
            ],
        },
    ]
    all_rows: List[dict] = []
    after: Optional[str] = None
    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
            while len(all_rows) < MAX_DEALS:
                page_limit = min(HUBSPOT_PAGE_LIMIT, MAX_DEALS - len(all_rows))
                body: dict = {
                    "filterGroups": filter_groups,
                    "properties": HUBSPOT_DEAL_PROPERTIES,
                    "limit": page_limit,
                }
                if after:
                    body["after"] = after
                r = await client.post(
                    HUBSPOT_DEAL_SEARCH_URL, headers=headers, json=body, timeout=HTTP_TIMEOUT
                )
                if r.status_code == 403:
                    logger.warning(
                        "HubSpot deals API returned 403. Grant the "
                        "`crm.objects.deals.read` (and `crm.schemas.deals.read` if required) "
                        "scope; returning no deals for enrichment."
                    )
                    return []
                r.raise_for_status()
                data = r.json() or {}
                batch = data.get("results", []) or []
                all_rows.extend(batch)
                paging = data.get("paging") or {}
                nxt = (paging.get("next") or {}) if isinstance(paging, dict) else {}
                after = nxt.get("after")
                if not after or not batch or len(all_rows) >= MAX_DEALS:
                    break
            if len(all_rows) > MAX_DEALS:
                all_rows = all_rows[:MAX_DEALS]
            if not all_rows:
                return []
            sem = asyncio.Semaphore(_HUBSPOT_CONCURRENCY)
            owners, stage_labels = await asyncio.gather(
                _hubspot_owners(client, headers), _hubspot_stage_labels(client, headers)
            )

            async def build_one(p: dict) -> DealRecord:
                did = str(p.get("id", ""))
                pr = p.get("properties") or {}
                name = (pr.get("dealname") or "(no name)").strip()
                st = (pr.get("dealstage") or "").strip()
                outcome = _outcome_from_hubspot_stage(st)
                closed_outcome = None
                if pr.get("hs_is_closed_won") == "true":
                    closed_outcome = "won"
                elif pr.get("hs_is_closed") == "true":
                    closed_outcome = "lost"
                owner = owners.get(str(pr.get("hubspot_owner_id") or ""), {})
                created = _parse_hs_datetime_string(pr.get("createdate"))
                close_raw = pr.get("closedate")
                closed = _parse_hs_datetime_string(close_raw)
                if close_raw is not None and not isinstance(close_raw, str) and not closed:
                    close_date_str = str(close_raw)
                elif close_raw and isinstance(close_raw, str):
                    close_date_str = close_raw
                elif closed:
                    close_date_str = closed.date().isoformat()
                else:
                    close_date_str = None
                lost_r = (pr.get("hs_closed_lost_reason") or "").strip() or None
                ddays = _days_between_utc(created, closed) if created and closed else None
                try:
                    if enrich:
                        async with sem:
                            nlist, ctitle = await _hubspot_enrich_deal(client, headers, did)
                    else:
                        nlist, ctitle = [], None
                except Exception as ex:
                    logger.debug("HubSpot per-deal enrichment skipped for %s: %s", did, ex)
                    nlist, ctitle = [], None
                return DealRecord(
                    deal_id=did,
                    name=name,
                    stage=st,
                    outcome=outcome,
                    amount=_parse_float_or_none(pr.get("amount")),
                    close_date=close_date_str,
                    lost_reason=lost_r,
                    notes=nlist,
                    contact_title=ctitle,
                    days_in_pipeline=ddays,
                    source="hubspot",
                    stage_label=stage_labels.get(st) or None,
                    closed_outcome=closed_outcome,
                    created_date=created.isoformat() if created else None,
                    owner_email=owner.get("email") or None,
                    owner_name=" ".join(
                        x for x in (owner.get("firstName"), owner.get("lastName")) if x
                    )
                    or None,
                )

            out: List[DealRecord] = list(await asyncio.gather(*[build_one(x) for x in all_rows]))
        return out
    except httpx.HTTPStatusError as e:
        if e.response is not None and e.response.status_code == 403:
            logger.warning(
                "HubSpot deals request failed (403). Ensure `crm.objects.deals.read` scope; "
                "returning no deals."
            )
            return []
        logger.warning("HubSpot deals pull failed: %s", e, exc_info=True)
        return []
    except Exception as e:
        logger.warning("HubSpot deals pull failed: %s", e, exc_info=True)
        return []


# --- PART 3: Salesforce -----------------------------------------------------


def _sf_url(instance_url: str) -> str:
    return f"{str(instance_url).rstrip('/')}/services/data/{SF_API_VERSION}"


def _sf_quoted_in_list(ids: List[str]) -> str:
    return ",".join("'" + i.replace("'", "''") + "'" for i in ids)


async def pull_salesforce_deals(
    access_token: str,
    instance_url: str,
    timeline_days: int = 90,
) -> List[DealRecord]:
    base = _sf_url(instance_url)
    headers = {"Authorization": f"Bearer {access_token}"}
    q = (
        f"SELECT Id, Name, StageName, CloseDate, Amount, Probability, "
        f"Description, LeadSource, Type, CreatedDate, LastModifiedDate, "
        f"IsClosed, IsWon, Owner.Email, Owner.Name "
        f"FROM Opportunity "
        f"WHERE LastModifiedDate = LAST_N_DAYS:{int(timeline_days)} "
        f"ORDER BY LastModifiedDate DESC LIMIT 500"
    )
    out: List[DealRecord] = []
    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
            url = f"{base}/query?q={quote(q, safe=':&')}"
            r = await client.get(url, headers=headers, timeout=HTTP_TIMEOUT)
            if r.status_code == 401:
                logger.warning(
                    "Salesforce deal query returned 401 (access token invalid or expired); "
                    "returning no deals."
                )
                return []
            r.raise_for_status()
            j = r.json() or {}
            recs = j.get("records", []) or []
            if not recs:
                return []
            ids: List[str] = [x["Id"] for x in recs if x.get("Id")]

            # Notes: classic Note on Parent (Opportunity Id)
            by_id_notes: Dict[str, List[str]] = {i: [] for i in ids}
            for a in range(0, len(ids), _SF_CHUNK):
                part = ids[a : a + _SF_CHUNK]
                in_list = _sf_quoted_in_list(part)
                nq = (
                    f"SELECT Id, ParentId, Body, Title "
                    f"FROM Note "
                    f"WHERE ParentId IN ({in_list}) AND IsDeleted = false"
                )
                nurl = f"{base}/query?q={quote(nq, safe=':&')}"
                nr = await client.get(nurl, headers=headers, timeout=HTTP_TIMEOUT)
                if nr.status_code == 401:
                    logger.warning(
                        "Salesforce note query 401; returning opportunity rows without note bodies."
                    )
                elif nr.status_code == 200:
                    for row in (nr.json() or {}).get("records", []) or []:
                        pid = row.get("ParentId")
                        b = (row.get("Body") or "").strip()
                        if pid and b:
                            by_id_notes.setdefault(pid, []).append(b)
                # ignore other errors for note supplement

            # Primary contact title per opportunity
            by_opp_ctitle: Dict[str, Optional[str]] = {i: None for i in ids}
            for a in range(0, len(ids), _SF_CHUNK):
                part = ids[a : a + _SF_CHUNK]
                in_list = _sf_quoted_in_list(part)
                cq = (
                    f"SELECT OpportunityId, IsPrimary, ContactId, "
                    f"Contact.Title, ContactId "
                    f"FROM OpportunityContactRole "
                    f"WHERE IsPrimary = true AND OpportunityId IN ({in_list})"
                )
                cr = await client.get(
                    f"{base}/query?q={quote(cq, safe=':&')}",
                    headers=headers,
                    timeout=HTTP_TIMEOUT,
                )
                if cr.status_code == 200:
                    for row in (cr.json() or {}).get("records", []) or []:
                        oid = row.get("OpportunityId")
                        contact = row.get("Contact")
                        t = None
                        if isinstance(contact, dict):
                            t = (contact.get("Title") or "").strip() or None
                        if not t:
                            t = (row.get("Title") or "").strip() or None
                        if oid and t and by_opp_ctitle.get(oid) is None:
                            by_opp_ctitle[oid] = t

            for r in recs:
                op_id = r.get("Id", "")
                stg = (r.get("StageName") or "").strip()
                cdt = r.get("CreatedDate")
                cld = r.get("CloseDate")
                created = _parse_hs_datetime_string(cdt) if cdt else None
                closed = _parse_hs_datetime_string(cld) if cld else None
                close_str = None
                if isinstance(cld, str):
                    close_str = cld[:10] if len(cld) >= 10 else cld
                elif closed:
                    close_str = closed.date().isoformat()
                ddays = _days_between_utc(created, closed) if created and closed else None
                desc = (r.get("Description") or "").strip()
                note_list = list(by_id_notes.get(op_id) or [])
                if desc and desc not in note_list:
                    note_list = [desc] + note_list
                out.append(
                    DealRecord(
                        deal_id=op_id,
                        name=(r.get("Name") or "(no name)").strip(),
                        stage=stg,
                        outcome=_outcome_from_salesforce_stage(stg),
                        closed_outcome=(
                            ("won" if r.get("IsWon") else "lost") if r.get("IsClosed") else None
                        ),
                        created_date=created.isoformat() if created else None,
                        owner_email=(r.get("Owner") or {}).get("Email"),
                        owner_name=(r.get("Owner") or {}).get("Name"),
                        amount=_parse_float_or_none(r.get("Amount")),
                        close_date=close_str,
                        lost_reason=None,
                        notes=note_list,
                        contact_title=by_opp_ctitle.get(op_id),
                        days_in_pipeline=ddays,
                        source="salesforce",
                    )
                )
    except httpx.HTTPStatusError as e:
        if e.response is not None and e.response.status_code == 401:
            logger.warning(
                "Salesforce request returned 401; cannot load deals. Reconnect the CRM if needed."
            )
            return []
        logger.warning("Salesforce deals pull failed: %s", e, exc_info=True)
        return []
    except Exception as e:
        logger.warning("Salesforce deals pull failed: %s", e, exc_info=True)
        return []
    return out


# --- PART 4: unified puller -------------------------------------------------


def _pick_oauth_crm_connection(organization_id: UUID) -> Optional[str]:
    with get_db_session() as db:
        for provider in ("hubspot", "salesforce"):
            c = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                    CRMConnection.status == "connected",
                )
                .first()
            )
            if c and c.credentials_encrypted:
                return provider
    return None


async def pull_deals_for_org(
    organization_id: UUID,
    timeline_days: int = 90,
    enrich: bool = True,
) -> List[DealRecord]:
    try:
        provider = _pick_oauth_crm_connection(organization_id)
        if not provider:
            return []
        data = CRMData()
        creds = await data.get_credentials(organization_id, provider)
        if not creds or not creds.access_token:
            return []
        if creds.refresh_token and creds.is_expired():
            from app.features.crm.providers import get_provider

            creds = await get_provider(provider).refresh_tokens(creds)
            await data.update_credentials(organization_id, provider, creds)
        if provider == "hubspot":
            deals = await pull_hubspot_deals(
                access_token=creds.access_token,
                timeline_days=timeline_days,
                enrich=enrich,
            )
        elif provider == "salesforce":
            if not creds.instance_url:
                logger.warning(
                    "Salesforce instance_url missing; cannot load deals for org %s", organization_id
                )
                return []
            deals = await pull_salesforce_deals(
                access_token=creds.access_token,
                instance_url=creds.instance_url,
                timeline_days=timeline_days,
            )
        else:
            return []
        logger.info(
            "CRM deal pull: org=%s provider=%s timeline_days=%s deals=%s",
            organization_id,
            provider,
            timeline_days,
            len(deals),
        )
        if deals:
            from app.features.analytics_hub.crm import save_deals

            await asyncio.to_thread(save_deals, organization_id, deals)
        return deals
    except Exception as e:
        logger.warning("pull_deals_for_org failed: %s", e, exc_info=True)
        return []
