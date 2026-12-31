"""Salesforce, HubSpot, and Microsoft Dynamics 365."""

from __future__ import annotations

import base64
from datetime import timedelta
from urllib.parse import unquote

from app.core.config import settings
from app.features.admin_portal import connector_tools as ct
from app.workspace.connectors.base import ConnectorError
from app.workspace.connectors.crm.salesforce import SF_API_VERSION

from .base import (
    BaseIntegrationAdapter,
    Creds,
    Deal,
    Event,
    Field_,
    MicrosoftOAuth,
    SyncResult,
    body_json,
    digest,
    email,
    emails,
    fresh,
    get,
    host_in,
    http,
    mac,
    now,
    num,
    require,
    same,
    when,
)

PAGE = 200


def _since(cursor):
    return when(cursor) or now() - timedelta(days=365)


class CrmAdapter(BaseIntegrationAdapter):
    category = "crm"
    options_label = "CRM field"
    default_mapping: dict = {}

    async def write_back(self, creds: Creds, external_id: str, values: dict[str, str]) -> None:
        raise NotImplementedError


class Salesforce(CrmAdapter):
    provider, name = "salesforce", "Salesforce"
    description = "Sync opportunities and contacts, and write call insights back to opportunities."
    client = "SALESFORCE"
    authorize_url = "https://login.salesforce.com/services/oauth2/authorize"
    token_url = "https://login.salesforce.com/services/oauth2/token"
    scopes = ("api", "refresh_token")
    pkce = True
    default_mapping = {"next_steps": "NextStep"}
    webhook_help = (
        "Have a Salesforce Flow or middleware post signed events here to refresh deals "
        "immediately. Deals also sync on a schedule."
    )

    def _creds(self, out, extra, old=None):
        c = super()._creds(out, extra, old)
        c.extra["instance_url"] = host_in(
            out.get("instance_url") or extra.get("instance_url"), "salesforce.com", "force.com"
        )
        c.expires_at = (now() + timedelta(minutes=50)).replace(tzinfo=None)
        return c

    async def identify(self, creds, out):
        me = await get(f"{self._base(creds)}/services/oauth2/userinfo", creds)
        creds.extra.update(
            account_id=me.get("organization_id"), account=me.get("preferred_username")
        )
        return creds

    def _base(self, creds):
        return host_in(creds.extra.get("instance_url"), "salesforce.com", "force.com")

    def _api(self, creds):
        return f"{self._base(creds)}/services/data/{SF_API_VERSION}"

    async def sync_records(self, creds, config, cursor):
        since = _since(cursor).strftime("%Y-%m-%dT%H:%M:%SZ")
        soql = (
            "SELECT Id, Name, StageName, Amount, CloseDate, IsClosed, IsWon, NextStep, "
            "Description, LastModifiedDate, Account.Name, Owner.Email, "
            "(SELECT Contact.Email FROM OpportunityContactRoles) FROM Opportunity "
            f"WHERE LastModifiedDate > {since} ORDER BY LastModifiedDate ASC LIMIT {PAGE}"
        )
        rows = (await get(f"{self._api(creds)}/query", creds, params={"q": soql})).get(
            "records", []
        )
        deals = [
            Deal(
                r["Id"],
                r.get("Name") or "Opportunity",
                r.get("StageName"),
                num(r.get("Amount")),
                r.get("CloseDate"),
                ("won" if r.get("IsWon") else "lost") if r.get("IsClosed") else "open",
                (r.get("Account") or {}).get("Name"),
                email((r.get("Owner") or {}).get("Email")),
                emails(
                    (x.get("Contact") or {}).get("Email")
                    for x in (r.get("OpportunityContactRoles") or {}).get("records", [])
                ),
                r.get("NextStep"),
                r.get("Description"),
                when(r.get("LastModifiedDate")),
            )
            for r in rows
        ]
        last = deals[-1].updated_at if deals else None
        return SyncResult(deals=deals, cursor=last.isoformat() if last else cursor)

    async def options(self, creds, query=""):
        meta = await get(f"{self._api(creds)}/sobjects/Opportunity/describe", creds)
        return [
            {"id": f["name"], "label": f"{f['label']} ({f['name']})"}
            for f in meta.get("fields", [])
            if f.get("updateable") and f.get("type") in ("string", "textarea")
        ]

    async def write_back(self, creds, external_id, values):
        values = {k: v[:255] if k == "NextStep" else v for k, v in values.items()}
        await http(
            "PATCH",
            f"{self._api(creds)}/sobjects/Opportunity/{ct._id(external_id, '[A-Za-z0-9]{15,18}')}",
            creds,
            json=values,
        )

    async def disconnect(self, creds):
        await http(
            "POST",
            "https://login.salesforce.com/services/oauth2/revoke",
            data={"token": creds.refresh_token or creds.access_token},
        )


HUB = "https://api.hubapi.com"


class HubSpot(CrmAdapter):
    provider, name = "hubspot", "HubSpot"
    description = (
        "Sync deals and associated contacts, and write call insights back to deal properties."
    )
    client = "HUBSPOT"
    authorize_url = "https://app.hubspot.com/oauth/authorize"
    token_url = f"{HUB}/oauth/v1/token"
    default_mapping = {"next_steps": "hs_next_step"}
    key_fields = (Field_("api_key", "Private app access token", True),)
    key_help = (
        "Create a private app in HubSpot with read access to deals, contacts, and owners, "
        "and write access to deals."
    )
    webhook = "app"
    webhook_help = "Set this as the target URL for deal webhooks in your HubSpot app."

    @property
    def scopes(self):
        return tuple(settings.HUBSPOT_OAUTH_SCOPES.split())

    @property
    def auth_params(self):
        opt = settings.HUBSPOT_OAUTH_OPTIONAL_SCOPES.strip()
        return {"optional_scope": opt} if opt else {}

    def app_secret(self):
        return settings.HUBSPOT_CLIENT_SECRET

    async def identify(self, creds, out):
        info = await get(f"{HUB}/account-info/v3/details", creds)
        creds.extra.update(
            account_id=str(info.get("portalId")), account=f"Portal {info.get('portalId')}"
        )
        return creds

    async def from_key(self, given):
        return await self.identify(Creds(access_token=given["api_key"]), {})

    async def _post(self, creds, path, body):
        return (await http("POST", HUB + path, creds, json=body)).json()

    async def sync_records(self, creds, config, cursor):
        since = int(_since(cursor).timestamp() * 1000)
        props = [
            "dealname",
            "dealstage",
            "amount",
            "closedate",
            "hubspot_owner_id",
            "hs_next_step",
            "description",
            "hs_lastmodifieddate",
            "hs_is_closed",
            "hs_is_closed_won",
        ]
        rows = (
            await self._post(
                creds,
                "/crm/v3/objects/deals/search",
                {
                    "filterGroups": [
                        {
                            "filters": [
                                {
                                    "propertyName": "hs_lastmodifieddate",
                                    "operator": "GT",
                                    "value": str(since),
                                }
                            ]
                        }
                    ],
                    "sorts": [{"propertyName": "hs_lastmodifieddate", "direction": "ASCENDING"}],
                    "properties": props,
                    "limit": 100,
                },
            )
        ).get("results", [])
        if not rows:
            return SyncResult(cursor=cursor)
        links = await self._post(
            creds,
            "/crm/v4/associations/deals/contacts/batch/read",
            {"inputs": [{"id": r["id"]} for r in rows]},
        )
        by_deal = {
            str(x["from"]["id"]): [str(t["toObjectId"]) for t in x.get("to", [])][:20]
            for x in links.get("results", [])
        }
        people: dict = {}
        wanted = list(dict.fromkeys(i for v in by_deal.values() for i in v))[:500]
        for i in range(0, len(wanted), 100):
            got = await self._post(
                creds,
                "/crm/v3/objects/contacts/batch/read",
                {
                    "properties": ["email", "company"],
                    "inputs": [{"id": x} for x in wanted[i : i + 100]],
                },
            )
            people.update({str(x["id"]): x.get("properties") or {} for x in got.get("results", [])})
        try:
            owners = {
                str(o["id"]): o.get("email")
                for o in (await get(f"{HUB}/crm/v3/owners", creds, params={"limit": 500})).get(
                    "results", []
                )
            }
        except ConnectorError as e:
            if e.status_code != 403:
                raise
            owners = {}  # older grants lack crm.objects.owners.read
        stages = {
            s["id"]: s["label"]
            for p in (await get(f"{HUB}/crm/v3/pipelines/deals", creds)).get("results", [])
            for s in p.get("stages", [])
        }
        deals = []
        for r in rows:
            p = r.get("properties") or {}
            who = [people.get(i, {}) for i in by_deal.get(str(r["id"]), [])]
            closed = p.get("hs_is_closed") == "true"
            deals.append(
                Deal(
                    str(r["id"]),
                    p.get("dealname") or "Deal",
                    stages.get(p.get("dealstage"), p.get("dealstage")),
                    num(p.get("amount")),
                    (p.get("closedate") or "")[:10] or None,
                    (
                        ("won" if p.get("hs_is_closed_won") == "true" else "lost")
                        if closed
                        else "open"
                    ),
                    next((w["company"] for w in who if w.get("company")), None),
                    email(owners.get(str(p.get("hubspot_owner_id")))),
                    emails(w.get("email") for w in who),
                    p.get("hs_next_step"),
                    p.get("description"),
                    when(p.get("hs_lastmodifieddate")),
                )
            )
        last = deals[-1].updated_at
        return SyncResult(deals=deals, cursor=last.isoformat() if last else cursor)

    async def options(self, creds, query=""):
        rows = (await get(f"{HUB}/crm/v3/properties/deals", creds)).get("results", [])
        return [
            {"id": f["name"], "label": f"{f['label']} ({f['name']})"}
            for f in rows
            if f.get("type") == "string"
            and f.get("fieldType") in ("text", "textarea")
            and not (f.get("modificationMetadata") or {}).get("readOnlyValue")
            and not f.get("calculated")
            and not f.get("hidden")
        ]

    async def write_back(self, creds, external_id, values):
        await http(
            "PATCH",
            f"{HUB}/crm/v3/objects/deals/{ct._id(external_id, '[0-9]{1,30}')}",
            creds,
            json={"properties": values},
        )

    def _events(self, raw):
        body = body_json(raw)
        require(
            isinstance(body, list) and body and all(isinstance(e, dict) for e in body),
            "Unexpected body",
        )
        return body

    def account_of(self, headers, raw):
        return str(self._events(raw)[0].get("portalId"))

    def verify_webhook(self, headers, raw, secret, url):
        ts = fresh(headers.get("x-hubspot-request-timestamp"))
        want = base64.b64encode(
            mac(secret, f"POST{unquote(url)}".encode() + raw + ts.encode())
        ).decode()
        require(bool(secret) and same(headers.get("x-hubspot-signature-v3"), want))
        # One stored event per portal in the batch; handling is a single incremental sync.
        groups: dict = {}
        for e in self._events(raw):
            groups.setdefault(str(e.get("portalId")), []).append(e)
        return [
            Event(
                f"{k}:{v[0].get('eventId') or digest(raw)}",
                str(v[0].get("subscriptionType") or "deal"),
                {"account_id": k, "events": v[:100]},
            )
            for k, v in groups.items()
        ]

    async def disconnect(self, creds):
        if creds.refresh_token:
            await http("DELETE", f"{HUB}/oauth/v1/refresh-tokens/{ct._id(creds.refresh_token)}")


class Dynamics(MicrosoftOAuth, CrmAdapter):
    provider, name = "dynamics", "Microsoft Dynamics 365"
    description = "Sync opportunities from Dataverse and write call insights back."
    auth_scope = "workspace"
    default_mapping = {"pain_points": "customerpainpoints", "next_steps": "proposedsolution"}
    connect_fields = (
        Field_("org_url", "Dynamics environment URL", hint="https://yourorg.crm.dynamics.com"),
    )
    webhook_help = (
        "Have Power Automate post signed events here to refresh opportunities immediately. "
        "Opportunities also sync on a schedule."
    )

    def prepare(self, given):
        return {"org_url": host_in(given.get("org_url"), "dynamics.com")}

    def scope_for(self, extra):
        return f"offline_access {extra['org_url']}/user_impersonation"

    async def identify(self, creds, out):
        me = await get(f"{self._api(creds)}/WhoAmI", creds)
        creds.extra.update(account_id=me.get("OrganizationId"), account=creds.extra["org_url"][8:])
        return creds

    def _api(self, creds):
        return host_in(creds.extra.get("org_url"), "dynamics.com") + "/api/data/v9.2"

    async def sync_records(self, creds, config, cursor):
        since = _since(cursor).strftime("%Y-%m-%dT%H:%M:%SZ")
        data = await get(
            f"{self._api(creds)}/opportunities",
            creds,
            params={
                "$select": "opportunityid,name,stepname,estimatedvalue,estimatedclosedate,statecode,"
                "description,proposedsolution,emailaddress,modifiedon",
                "$expand": "parentcontactid($select=emailaddress1),parentaccountid($select=name),"
                "owninguser($select=internalemailaddress)",
                "$filter": f"modifiedon gt {since}",
                "$orderby": "modifiedon asc",
                "$top": str(PAGE),
            },
        )
        deals = [
            Deal(
                r["opportunityid"],
                r.get("name") or "Opportunity",
                r.get("stepname"),
                num(r.get("estimatedvalue")),
                (r.get("estimatedclosedate") or "")[:10] or None,
                {1: "won", 2: "lost"}.get(r.get("statecode"), "open"),
                (r.get("parentaccountid") or {}).get("name"),
                email((r.get("owninguser") or {}).get("internalemailaddress")),
                emails(
                    [(r.get("parentcontactid") or {}).get("emailaddress1"), r.get("emailaddress")]
                ),
                r.get("proposedsolution"),
                r.get("description"),
                when(r.get("modifiedon")),
            )
            for r in data.get("value", [])
        ]
        last = deals[-1].updated_at if deals else None
        return SyncResult(deals=deals, cursor=last.isoformat() if last else cursor)

    async def options(self, creds, query=""):
        base = f"{self._api(creds)}/EntityDefinitions(LogicalName='opportunity')/Attributes"
        out = []
        for kind in ("MemoAttributeMetadata", "StringAttributeMetadata"):
            rows = (
                await get(
                    f"{base}/Microsoft.Dynamics.CRM.{kind}",
                    creds,
                    params={"$select": "LogicalName,DisplayName,IsValidForUpdate"},
                )
            ).get("value", [])
            for f in rows:
                label = ((f.get("DisplayName") or {}).get("UserLocalizedLabel") or {}).get("Label")
                if f.get("IsValidForUpdate") and label:
                    out.append({"id": f["LogicalName"], "label": f"{label} ({f['LogicalName']})"})
        return out

    async def write_back(self, creds, external_id, values):
        await http(
            "PATCH",
            f"{self._api(creds)}/opportunities({ct._id(external_id, '[0-9a-fA-F-]{36}')})",
            creds,
            json=values,
        )
