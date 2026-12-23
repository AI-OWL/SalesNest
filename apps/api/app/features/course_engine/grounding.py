"""Tenant policy vault + verified vehicle grounding. Never invents APR or incentives."""

from __future__ import annotations

import hashlib
import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from app.core.database import get_db_session
from app.features.course_engine.studio import ACCORD_2026_PHOTOS
from app.models.company_dna import CompanyDna

logger = logging.getLogger(__name__)

VERIFIED_AT = "2026-12-01T00:00:00+00:00"

# Official 2026 Honda Accord gallery stills. VIN/sticker still required on the lot.
ACCORD_PHOTOS = ACCORD_2026_PHOTOS

# Honda News 2026 pricing/EPA + 2026 spec table. Destination is published separately; quotes stay MSRP + fee disclaimer.
ACCORD_2026_TRIMS: List[Dict[str, Any]] = [
    {
        "id": "lx",
        "name": "LX",
        "msrp": 28395,
        "priorMsrp": 28295,
        "powertrain": "1.5L Turbo 192 hp / 192 lb-ft",
        "mpg": "29/37/32",
        "priorMpg": "29/37/32",
        "seating": "Cloth",
        "wheels": "17-in. Blade Silver",
        "priorWheels": "17-in. Blade Silver",
        "screen": "9-in. touchscreen",
        "priorScreen": "7-in. touchscreen",
        "notes": "Base sedan. No heated seats, moonroof, or BSI.",
        "features": [
            "1.5L turbo, CVT, 192 hp",
            "29/37/32 EPA MPG",
            "9-in. touchscreen with wireless CarPlay and Android Auto",
            "Wireless phone charger",
            "10.2-in. digital cluster",
            "Honda Sensing standard",
            "17-in. wheels",
            "Cloth seats",
        ],
        "notIncluded": [
            "Heated front seats",
            "Moonroof",
            "Blind Spot Information",
            "Hybrid powertrain",
        ],
        "sayThis": "The LX is the value Accord: turbo, 29/37/32, and now a 9-inch screen with wireless CarPlay. Heated seats, moonroof, and Blind Spot start at SE.",
        "yearChanges": [
            "MSRP $28,295 → $28,395",
            "9-in. touchscreen replaces the 7-in. screen",
            "Wireless CarPlay and Android Auto are now standard",
            "Wireless phone charger is now standard",
            "MPG stays 29/37/32",
        ],
    },
    {
        "id": "se",
        "name": "SE",
        "msrp": 30695,
        "priorMsrp": 30560,
        "powertrain": "1.5L Turbo 192 hp / 192 lb-ft",
        "mpg": "28/36/31",
        "priorMpg": "29/37/32",
        "seating": "Cloth",
        "wheels": "19-in. Berlina Black machined",
        "priorWheels": "17-in. Berlina Black",
        "screen": "9-in. touchscreen",
        "priorScreen": "7-in. touchscreen",
        "notes": "Heated front seats, moonroof, BSI, 19-in. wheels.",
        "features": [
            "Everything a shopper expects on LX, plus comfort and safety add-ons",
            "Heated front seats",
            "One-touch moonroof",
            "Blind Spot Information with Cross Traffic Monitor",
            "Dual-zone climate",
            "10-way power driver seat",
            "19-in. wheels",
            "8-speaker audio",
        ],
        "notIncluded": ["Hybrid powertrain", "Leather seats", "12.3-in. screen"],
        "sayThis": "SE keeps the turbo and adds heated seats, a moonroof, Blind Spot, and 19-inch wheels. This year SE is 28/36/31, not the 2025 29/37/32.",
        "yearChanges": [
            "MSRP $30,560 → $30,695",
            "Wheels 17-in. → 19-in.",
            "EPA MPG 29/37/32 → 28/36/31",
            "9-in. touchscreen, wireless CarPlay, and wireless charger now standard",
        ],
    },
    {
        "id": "sport-hybrid",
        "name": "Sport Hybrid",
        "msrp": 33795,
        "priorMsrp": 33655,
        "powertrain": "2.0L 2-motor hybrid 204 hp / 247 lb-ft",
        "mpg": "46/41/44",
        "priorMpg": "46/41/44",
        "seating": "Cloth",
        "wheels": "19-in. Berlina Black machined",
        "priorWheels": "19-in. Berlina Black machined",
        "screen": "12.3-in. touchscreen",
        "priorScreen": "12.3-in. touchscreen",
        "notes": "First hybrid. Cloth seats, heated front seats, 12.3-in. screen. Leather starts at EX-L.",
        "features": [
            "2.0L two-motor hybrid, 204 hp / 247 lb-ft",
            "46/41/44 EPA MPG",
            "12.3-in. touchscreen",
            "Heated cloth front seats",
            "Moonroof",
            "Leather-wrapped wheel and shift knob",
            "Sport pedals and gloss-black spoiler",
            "Blind Spot Information",
        ],
        "notIncluded": [
            "Leather seats",
            "Driver memory",
            "Ventilated seats",
            "Head-up display",
            "Bose audio",
        ],
        "sayThis": "Sport Hybrid is the first hybrid: 204 hp, 46/41/44, 12.3-inch screen, and heated cloth seats. Leather starts at EX-L. HUD and ventilated seats are Touring.",
        "yearChanges": [
            "MSRP $33,655 → $33,795",
            "Black window trim and black decklid badging",
            "MPG stays 46/41/44",
            "Heated front seats remain standard, as on the 2025 hybrid",
        ],
    },
    {
        "id": "ex-l-hybrid",
        "name": "EX-L Hybrid",
        "msrp": 35095,
        "priorMsrp": 34940,
        "powertrain": "2.0L 2-motor hybrid 204 hp / 247 lb-ft",
        "mpg": "51/44/48",
        "priorMpg": "51/44/48",
        "seating": "Leather",
        "wheels": "17-in. Pewter Gray",
        "priorWheels": "17-in. Pewter Gray",
        "screen": "12.3-in. touchscreen",
        "priorScreen": "12.3-in. touchscreen",
        "notes": "Leather, memory, 51/44/48. Highest Accord MPG.",
        "features": [
            "Highest Accord EPA: 51/44/48",
            "Leather-trimmed seats",
            "Driver memory",
            "4-way power passenger seat",
            "Front and rear parking sensors",
            "Heated side mirrors with turn signals",
            "17-in. Pewter Gray wheels",
        ],
        "notIncluded": ["19-in. Sport wheels", "HUD", "Bose", "Ventilated seats"],
        "sayThis": "EX-L is the comfort hybrid: leather, memory, parking sensors, and the best MPG in the lineup at 51/44/48.",
        "yearChanges": [
            "MSRP $34,940 → $35,095",
            "MPG stays 51/44/48",
            "Leather, memory, and parking sensors remain the EX-L step-up",
        ],
    },
    {
        "id": "sport-l-hybrid",
        "name": "Sport-L Hybrid",
        "msrp": 35495,
        "priorMsrp": 35375,
        "powertrain": "2.0L 2-motor hybrid 204 hp / 247 lb-ft",
        "mpg": "46/41/44",
        "priorMpg": "46/41/44",
        "seating": "Leather",
        "wheels": "19-in. matte Berlina Black",
        "priorWheels": "19-in. matte Berlina Black",
        "screen": "12.3-in. touchscreen",
        "priorScreen": "12.3-in. touchscreen",
        "notes": "Sport look with leather and memory. 46/41/44, not EX-L MPG.",
        "features": [
            "Leather seats and driver memory",
            "Matte 19-in. wheels",
            "Sport pedals and gloss-black spoiler",
            "46/41/44 EPA MPG",
            "12.3-in. touchscreen",
        ],
        "notIncluded": ["EX-L 51/44/48 MPG", "Parking sensors", "HUD", "Bose", "Ventilated seats"],
        "sayThis": "Sport-L is the leather Sport: same 46/41/44 as Sport Hybrid, plus leather and memory. If they want the 51 city rating, that is EX-L.",
        "yearChanges": [
            "MSRP $35,375 → $35,495",
            "Black decklid badging added with the Sport-L exterior refresh",
            "MPG stays 46/41/44",
        ],
    },
    {
        "id": "touring-hybrid",
        "name": "Touring Hybrid",
        "msrp": 39495,
        "priorMsrp": 39300,
        "powertrain": "2.0L 2-motor hybrid 204 hp / 247 lb-ft",
        "mpg": "46/41/44",
        "priorMpg": "46/41/44",
        "seating": "Leather",
        "wheels": "19-in. Berlina Black machined",
        "priorWheels": "19-in. Berlina Black machined",
        "screen": "12.3-in. touchscreen",
        "priorScreen": "12.3-in. touchscreen",
        "notes": "Google built-in, HUD, Bose, ventilated seats, heated rear seats.",
        "features": [
            "Google built-in",
            "6-in. head-up display",
            "Bose 12-speaker audio",
            "Ventilated front seats",
            "Heated rear outboard seats",
            "Heated steering wheel",
            "Acoustic glass",
            "Low Speed Braking Control",
        ],
        "notIncluded": [],
        "sayThis": "Touring is the fully loaded hybrid: HUD, Bose, Google built-in, ventilated seats, and heated rear seats. Confirm each item on this VIN’s sticker.",
        "yearChanges": [
            "MSRP $39,300 → $39,495",
            "MPG stays 46/41/44",
            "HUD, Bose, ventilated seats, and Google built-in remain Touring-only",
        ],
    },
]

ACCORD_YEAR_COMPARE: Dict[str, Any] = {
    "currentYear": 2026,
    "priorYear": 2025,
    "verifiedAt": VERIFIED_AT,
    "sourceUrls": [
        "https://hondanews.com/en-US/honda-automobiles/releases/2026-honda-accord-pricing-epa-ratings",
        "https://hondanews.com/en-US/honda-automobiles/releases/release-c26685400737027f7d053958c30909ed-2026-honda-accord-adds-more-standard-tech-and-sportier-styling-now-arriving-at-dealers",
        "https://hondanews.com/en-US/honda-automobiles/releases/release-e05d71587ae9f13f8215496ba80078eb-2025-honda-accord-pricing-and-epa-ratings",
        "https://hondanews.com/en-US/honda-automobiles/releases/2025-honda-accord-specifications-features",
    ],
    "lineupChanges": [
        {
            "title": "Bigger standard screen on LX and SE",
            "detail": "2026 LX and SE get a 9-inch touchscreen. 2025 LX and SE used a 7-inch screen. Hybrids stay on the 12.3-inch screen.",
            "appliesTo": "LX, SE",
        },
        {
            "title": "Wireless CarPlay and Android Auto on every Accord",
            "detail": "2025 LX and SE used wired CarPlay. 2026 makes wireless CarPlay and Android Auto standard across the lineup.",
            "appliesTo": "All trims",
        },
        {
            "title": "Wireless phone charger now standard",
            "detail": "2025 limited the Qi charger to hybrid trims. 2026 includes it on LX and SE as well.",
            "appliesTo": "All trims",
        },
        {
            "title": "SE moves to 19-inch wheels",
            "detail": "2025 SE used 17-inch wheels. 2026 SE uses 19-inch Berlina Black wheels with a machined face.",
            "appliesTo": "SE",
        },
        {
            "title": "SE fuel economy changed",
            "detail": "2025 SE was 29/37/32. 2026 SE is 28/36/31. LX stays 29/37/32.",
            "appliesTo": "SE",
        },
        {
            "title": "Sport Hybrid exterior is darker",
            "detail": "2026 Sport Hybrid adds black window trim. Sport and Sport-L add black decklid badging.",
            "appliesTo": "Sport Hybrid, Sport-L Hybrid",
        },
        {
            "title": "MSRP is up on every trim",
            "detail": "LX +$100, SE +$135, Sport Hybrid +$140, EX-L +$155, Sport-L +$120, Touring +$195 versus 2025 Honda News pricing. Destination and fees stay extra.",
            "appliesTo": "All trims",
        },
    ],
}

DEFAULT_POLICY_RULES = [
    {
        "policyId": "policy.pricing.disclaimer",
        "title": "Pricing disclaimer",
        "text": "MSRP excludes destination, taxes, title, license, and dealer fees. Verify live inventory and incentives before quoting.",
        "effectiveDate": "2026-01-01",
    },
    {
        "policyId": "policy.doc_fee",
        "title": "Doc fee honesty",
        "text": "Quote the posted documentary fee. Do not bury or invent a doc fee.",
        "effectiveDate": "2026-01-01",
    },
    {
        "policyId": "policy.apr.guardrail",
        "title": "APR and incentive guardrail",
        "text": "Never invent APRs, rebates, or incentives. Quote only current lender/OEM programs after VIN eligibility is confirmed.",
        "effectiveDate": "2026-01-01",
    },
    {
        "policyId": "policy.vin.sticker",
        "title": "VIN and window-sticker check",
        "text": "Walk the Monroney label and VIN before stating equipment, packages, or price.",
        "effectiveDate": "2026-01-01",
    },
    {
        "policyId": "policy.payback.honesty",
        "title": "Payback honesty",
        "text": "Do not promise a payback period or fuel savings unless the math uses the buyer's miles and current fuel price.",
        "effectiveDate": "2026-01-01",
    },
]


def _utcnow_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def parse_vehicle_query(query: str) -> Tuple[Optional[int], Optional[str], Optional[str]]:
    raw = (query or "").strip()
    year = None
    m = re.search(r"\b(20\d{2})\b", raw)
    if m:
        year = int(m.group(1))
    makes = (
        "honda",
        "toyota",
        "ford",
        "chevrolet",
        "chevy",
        "nissan",
        "hyundai",
        "kia",
        "subaru",
        "mazda",
        "volkswagen",
        "bmw",
        "mercedes",
        "lexus",
        "acura",
        "tesla",
        "rivian",
        "jeep",
        "ram",
        "gmc",
        "cadillac",
        "volvo",
        "audi",
        "porsche",
    )
    make = None
    low = raw.lower()
    for item in makes:
        if re.search(rf"\b{re.escape(item)}\b", low):
            make = "Chevrolet" if item == "chevy" else item.title()
            break
    model = None
    if make:
        rest = re.sub(rf"\b{year}\b" if year else r"$^", " ", raw, flags=re.I)
        rest = re.sub(rf"\b{re.escape(make)}\b", " ", rest, flags=re.I)
        rest = re.sub(r"\bchevy\b", " ", rest, flags=re.I)
        model = re.sub(r"\s+", " ", rest).strip(" -/") or None
    return year, make, model


def load_tenant_context(tenant_id: str, extra_docs: str = "") -> Dict[str, Any]:
    """Query Company Information as the policy vault + internal docs."""
    chunks: List[Dict[str, Any]] = []
    version_bits: List[str] = []
    try:
        org = UUID(str(tenant_id))
    except (TypeError, ValueError):
        org = None

    dna = None
    if org is not None:
        try:
            with get_db_session() as db:
                dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org).first()
                if dna:
                    db.expunge(dna)
        except Exception:
            logger.exception("policy vault load failed for tenant %s", tenant_id)
            dna = None

    def add_chunk(
        policy_id: str, title: str, text: str, effective: str, kind: str = "policy"
    ) -> None:
        body = (text or "").strip()
        if not body:
            return
        chunks.append(
            {
                "policyId": policy_id,
                "title": title,
                "text": body[:4000],
                "effectiveDate": effective,
                "kind": kind,
            }
        )
        version_bits.append(f"{policy_id}:{effective}:{len(body)}")

    for rule in DEFAULT_POLICY_RULES:
        add_chunk(rule["policyId"], rule["title"], rule["text"], rule["effectiveDate"])

    if dna is not None:
        stamp = (dna.updated_at or dna.created_at or datetime.now(timezone.utc)).date().isoformat()
        add_chunk(
            "policy.company.pricing", "Company pricing context", dna.pricing_context or "", stamp
        )
        add_chunk(
            "policy.company.product",
            "Company product description",
            dna.product_description or "",
            stamp,
        )
        add_chunk("policy.company.sales", "Sales methodology", dna.sales_methodology or "", stamp)
        objections = dna.objections_profile if isinstance(dna.objections_profile, list) else []
        for idx, item in enumerate(objections[:12]):
            if isinstance(item, dict):
                text = " — ".join(
                    str(item.get(k) or "")
                    for k in ("objection", "response", "handling")
                    if item.get(k)
                )
                if not text:
                    text = str(item)
            else:
                text = str(item)
            add_chunk(f"policy.company.objection.{idx+1}", f"Objection {idx+1}", text, stamp)
        files = dna.source_files if isinstance(dna.source_files, list) else []
        for idx, item in enumerate(files[:12]):
            if isinstance(item, dict):
                name = str(item.get("filename") or item.get("name") or f"doc-{idx+1}")
                excerpt = str(
                    item.get("excerpt") or item.get("text") or item.get("summary") or name
                )
            else:
                name, excerpt = f"doc-{idx+1}", str(item)
            add_chunk(f"doc.internal.{idx+1}", name, excerpt, stamp, kind="internal_doc")

    if extra_docs.strip():
        add_chunk(
            "doc.upload.pasted",
            "Uploaded / pasted materials",
            extra_docs.strip(),
            _utcnow_iso()[:10],
            "internal_doc",
        )

    digest = hashlib.sha256("|".join(version_bits).encode("utf-8")).hexdigest()[:12]
    return {
        "tenantId": str(tenant_id),
        "policyVaultVersion": f"vault-{digest}",
        "chunks": chunks,
        "policyIds": [c["policyId"] for c in chunks],
    }


def _is_accord_2026(
    query: str, year: Optional[int], make: Optional[str], model: Optional[str]
) -> bool:
    blob = f"{query} {year or ''} {make or ''} {model or ''}".lower()
    return "honda" in blob and "accord" in blob and (year == 2026 or "2026" in blob)


def fetch_vehicle_grounding(query: str) -> Dict[str, Any]:
    """Return verified specs + photo URLs. Upcoming/unconfirmed models stay unverified."""
    year, make, model = parse_vehicle_query(query)
    now_year = datetime.now(timezone.utc).year
    upcoming = bool(year and year > now_year) or "upcoming" in (query or "").lower()
    verified_accord = _is_accord_2026(query, year, make, model) and not upcoming

    if verified_accord:
        return {
            "status": "verified",
            "modelYear": 2026,
            "make": "Honda",
            "model": "Accord",
            "trims": ACCORD_2026_TRIMS,
            "yearCompare": ACCORD_YEAR_COMPARE,
            "photos": ACCORD_PHOTOS,
            "sourceUrl": "https://hondanews.com/en-US/honda-automobiles/releases/release-c26685400737027f7d053958c30909ed-2026-honda-accord-adds-more-standard-tech-and-sportier-styling-now-arriving-at-dealers",
            "verifiedAt": VERIFIED_AT,
            "disclosure": (
                "Destination, taxes, title, license, and dealer fees are excluded. "
                "Verify live inventory and incentives. Confirm VIN and window sticker before quoting."
            ),
            "specsVerified": True,
        }

    photos = {
        "exteriorUrl": None,
        "interiorUrl": None,
        "detailUrl": None,
        "engineUrl": None,
        "sourceUrl": None,
        "verifiedAt": None,
    }
    # Without a verified OEM trim sheet, do not invent MSRP, MPG, APR, or equipment.
    status = (
        "upcoming_unverified" if upcoming or (year is not None and year >= now_year) else "draft"
    )
    return {
        "status": status,
        "modelYear": year,
        "make": make,
        "model": model,
        "trims": [],
        "yearCompare": None,
        "photos": photos,
        "sourceUrl": None,
        "verifiedAt": None,
        "disclosure": "Verify OEM/VIN before quoting. Official trims, pricing, APR, and incentives are unconfirmed.",
        "specsVerified": False,
    }
