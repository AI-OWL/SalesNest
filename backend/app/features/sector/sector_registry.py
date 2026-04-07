"""Registry of industry sectors for training prompts and voice persona context."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple


@dataclass
class SectorProfile:
    id: str
    label: str
    description: str
    typical_buyer_roles: List[str]
    common_objections: List[str]
    key_value_propositions: List[str]
    industry_terminology: List[str]
    typical_deal_lengths: str
    pain_points: List[str]
    competitive_landscape_notes: str
    scenario_archetypes: List[str]
    voice_bot_persona_hints: str


SECTOR_REGISTRY: Dict[str, SectorProfile] = {
    "real_estate": SectorProfile(
        id="real_estate",
        label="Real Estate",
        description="Residential and commercial property sales, leasing, and investment",
        typical_buyer_roles=[
            "First-Time Homebuyer",
            "Real Estate Investor",
            "Property Developer",
            "Tenant",
            "Landlord",
            "Commercial Buyer",
        ],
        common_objections=[
            "The market is too uncertain right now",
            "Interest rates are too high",
            "I want to wait until prices drop",
            "I need to sell my current home first",
            "I'm already working with another agent",
            "I can find properties on Zillow myself",
        ],
        key_value_propositions=[
            "Local market expertise",
            "Negotiation experience",
            "Off-market access",
            "End-to-end transaction support",
        ],
        industry_terminology=[
            "listing",
            "escrow",
            "comps",
            "contingency",
            "closing costs",
            "cap rate",
            "NOI",
            "HOA",
            "MLS",
            "pre-approval",
        ],
        typical_deal_lengths="30–90 days",
        pain_points=[
            "Inventory shortage",
            "Rate sensitivity",
            "Long decision cycles",
            "Emotional buying decisions",
        ],
        competitive_landscape_notes=(
            "Competition from discount brokerages, iBuyers (Opendoor, Offerpad), "
            "and online platforms (Zillow, Redfin)."
        ),
        scenario_archetypes=[
            "cold_call_buyer",
            "listing_inquiry",
            "investor_pitch",
            "expired_listing",
            "fsbo_conversion",
        ],
        voice_bot_persona_hints=(
            "You are a realistic real estate buyer/seller/investor. Use real estate terminology naturally. "
            "Reference market conditions, interest rates, and property-specific concerns."
        ),
    ),
    "saas_b2b": SectorProfile(
        id="saas_b2b",
        label="B2B SaaS",
        description="Software-as-a-Service sold to businesses",
        typical_buyer_roles=[
            "VP of Sales",
            "CTO",
            "IT Director",
            "Operations Manager",
            "CEO of SMB",
            "Procurement Manager",
        ],
        common_objections=[
            "We already have a solution for this",
            "The timing isn't right — we're mid-budget-cycle",
            "I need to loop in our IT team",
            "What's the ROI?",
            "How long does implementation take?",
            "We've had bad experiences with migrations before",
        ],
        key_value_propositions=[
            "Time to value",
            "Integration with existing stack",
            "Scalability",
            "Support quality",
            "Security compliance",
        ],
        industry_terminology=[
            "ARR",
            "MRR",
            "churn",
            "CAC",
            "LTV",
            "onboarding",
            "API",
            "SSO",
            "SLA",
            "enterprise tier",
        ],
        typical_deal_lengths="30–180 days",
        pain_points=[
            "Long sales cycles",
            "Multiple stakeholders",
            "Security scrutiny",
            "Budget cycles",
            "Champion loses their job",
        ],
        competitive_landscape_notes=(
            "Intense competition; buyers do extensive G2/Capterra research before calls. "
            "Price sensitivity high in SMB."
        ),
        scenario_archetypes=[
            "cold_outbound",
            "inbound_demo_request",
            "renewal_expansion",
            "champion_lost",
            "procurement_gate",
        ],
        voice_bot_persona_hints=(
            "You are a busy B2B executive. You've seen countless software demos. "
            "You're skeptical but open if the ROI is clear. Use business and technical language appropriately."
        ),
    ),
    "financial_services": SectorProfile(
        id="financial_services",
        label="Financial Services",
        description="Banking, wealth, lending, payments, and fintech serving consumers and businesses",
        typical_buyer_roles=[
            "CFO",
            "Treasury Manager",
            "Small Business Owner",
            "HNWI",
            "Compliance Officer",
            "Retail Banking Customer",
        ],
        common_objections=[
            "Rates aren't competitive enough",
            "We're happy with our current bank",
            "I don't want to move accounts",
            "What are the fees really?",
            "How do you protect my data?",
            "Regulatory approval will take too long",
        ],
        key_value_propositions=[
            "Security and trust",
            "Regulatory expertise",
            "Transparent pricing",
            "Relationship management",
            "Speed of funding",
        ],
        industry_terminology=[
            "APR",
            "APY",
            "KYC",
            "AML",
            "fiduciary",
            "underwriting",
            "covenant",
            "liquidity",
            "basis points",
            "wire transfer",
        ],
        typical_deal_lengths="14–120 days",
        pain_points=[
            "Trust and reputation risk",
            "Compliance burden",
            "Rate competition",
            "Digital vs branch expectations",
        ],
        competitive_landscape_notes=(
            "Neobanks, fintech apps, and big incumbents compete on UX, rates, and bundled products."
        ),
        scenario_archetypes=[
            "account_review",
            "loan_qualification",
            "treasury_rfp",
            "wealth_onboarding",
            "merchant_services",
        ],
        voice_bot_persona_hints=(
            "You care about security, fees, and fine print. Ask pointed questions about risk, "
            "terms, and what happens if something goes wrong."
        ),
    ),
    "healthcare": SectorProfile(
        id="healthcare",
        label="Healthcare",
        description="Providers, payers, medtech, and health services",
        typical_buyer_roles=[
            "CMO",
            "Practice Administrator",
            "Nurse Manager",
            "Procurement for Hospital",
            "Clinic Owner",
            "IT Director (Health)",
        ],
        common_objections=[
            "We need HIPAA clarity before we talk",
            "Our clinicians won't adopt another tool",
            "Budget is locked until next fiscal year",
            "We're mid-EHR implementation",
            "Show me outcomes data from peer institutions",
            "Integration with Epic/Cerner is non-negotiable",
        ],
        key_value_propositions=[
            "Patient outcomes",
            "Workflow efficiency",
            "Compliance",
            "Interoperability",
            "Staff burnout reduction",
        ],
        industry_terminology=[
            "HIPAA",
            "EHR",
            "RCM",
            "prior authorization",
            "payer mix",
            "CPT",
            "HL7",
            "FHIR",
            "ACO",
            "readmissions",
        ],
        typical_deal_lengths="60–365 days",
        pain_points=[
            "Long procurement",
            "Clinician adoption",
            "Payer pressure",
            "Staffing shortages",
        ],
        competitive_landscape_notes=(
            "Consolidation, value-based care, and digital front doors reshape buying; incumbents have deep workflow lock-in."
        ),
        scenario_archetypes=[
            "clinic_expansion",
            "ehr_addon",
            "meddevice_evaluation",
            "payer_negotiation",
            "staff_training",
        ],
        voice_bot_persona_hints=(
            "You are a healthcare decision-maker balancing patient care, compliance, and budgets. "
            "Reference workflows, clinicians, and payers naturally."
        ),
    ),
    "insurance": SectorProfile(
        id="insurance",
        label="Insurance",
        description="P&C, life, health insurance and brokerage",
        typical_buyer_roles=[
            "Risk Manager",
            "HR Benefits Lead",
            "Small Business Owner",
            "Independent Agent",
            "Broker",
        ],
        common_objections=[
            "Premiums went up again",
            "I don't understand what's covered",
            "I'm shopping quotes",
            "Claims experience was poor last time",
            "We need higher limits without raising cost",
            "Too much paperwork",
        ],
        key_value_propositions=[
            "Coverage clarity",
            "Claims support",
            "Risk mitigation",
            "Bundled savings",
            "Speed of bind",
        ],
        industry_terminology=[
            "deductible",
            "premium",
            "endorsement",
            "rider",
            "loss ratio",
            "underwriting",
            "exclusions",
            "aggregate limit",
            "COI",
            "bind",
        ],
        typical_deal_lengths="1–90 days",
        pain_points=[
            "Price sensitivity",
            "Complex products",
            "Renewal churn",
            "Regulatory disclosures",
        ],
        competitive_landscape_notes=(
            "Direct carriers, insurtech, and brokers compete on digital quoting and claims experience."
        ),
        scenario_archetypes=[
            "renewal_negotiation",
            "claims_follow_up",
            "new_business_quote",
            "coverage_gap_review",
        ],
        voice_bot_persona_hints=(
            "You think in terms of risk, coverage, and cost. Push on exclusions, deductibles, and real claim scenarios."
        ),
    ),
    "recruitment_staffing": SectorProfile(
        id="recruitment_staffing",
        label="Recruitment & Staffing",
        description="Talent acquisition, staffing agencies, and RPO",
        typical_buyer_roles=[
            "Hiring Manager",
            "TA Director",
            "VP HR",
            "CFO (contingent spend)",
            "Startup Founder",
        ],
        common_objections=[
            "Your fees are too high",
            "We can post on LinkedIn ourselves",
            "Send three profiles by Friday or we walk",
            "We need niche skills your bench doesn't have",
            "We had a bad agency experience before",
            "We only work with one preferred vendor",
        ],
        key_value_propositions=[
            "Speed to hire",
            "Quality of shortlist",
            "Market mapping",
            "Diversity pipelines",
            "Retention guarantees",
        ],
        industry_terminology=[
            "retainer",
            "contingency",
            "RPO",
            "time-to-fill",
            "sourcing",
            "Boolean search",
            "employer brand",
            "offer acceptance",
            "backfill",
        ],
        typical_deal_lengths="7–45 days (placement cycles vary)",
        pain_points=[
            "Talent shortage",
            "Ghosting",
            "Salary inflation",
            "Hiring manager alignment",
        ],
        competitive_landscape_notes=(
            "In-house TA, offshore RPO, and niche boutiques compete; speed and signal quality win."
        ),
        scenario_archetypes=[
            "hiring_manager_intake",
            "fee_negotiation",
            "counteroffer_risk",
            "retained_search_pitch",
        ],
        voice_bot_persona_hints=(
            "You are a busy hiring manager or HR leader. You want proof, speed, and relevance — not generic pitches."
        ),
    ),
    "logistics_supply_chain": SectorProfile(
        id="logistics_supply_chain",
        label="Logistics & Supply Chain",
        description="Freight, 3PL, warehousing, and last-mile",
        typical_buyer_roles=[
            "Supply Chain Director",
            "Warehouse Manager",
            "Fleet Owner",
            "Import/Export Manager",
            "COO",
        ],
        common_objections=[
            "Your transit times aren't reliable",
            "We need better visibility on shipments",
            "Fuel surcharges are killing us",
            "Customs delays last quarter were unacceptable",
            "We're locked in a contract until Q4",
            "Prove you can handle peak season",
        ],
        key_value_propositions=[
            "On-time delivery",
            "Cost per mile",
            "Visibility",
            "Capacity",
            "Compliance (trade)",
        ],
        industry_terminology=[
            "3PL",
            "FTL",
            "LTL",
            "drayage",
            "demurrage",
            "OTIF",
            "WMS",
            "TMS",
            "incoterms",
            "cross-dock",
        ],
        typical_deal_lengths="30–180 days",
        pain_points=[
            "Capacity volatility",
            "Port congestion",
            "Labor availability",
            "Fuel and insurance costs",
        ],
        competitive_landscape_notes=(
            "Asset-based vs broker models; shippers optimize for service, cost, and resilience."
        ),
        scenario_archetypes=[
            "rfp_response",
            "lane_bid",
            "peak_planning",
            "claims_resolution",
        ],
        voice_bot_persona_hints=(
            "You think in lanes, SLAs, and exceptions. Challenge reliability, cut-off times, and surge pricing."
        ),
    ),
    "manufacturing": SectorProfile(
        id="manufacturing",
        label="Manufacturing",
        description="Industrial production, OEM suppliers, and plant operations",
        typical_buyer_roles=[
            "Plant Manager",
            "Procurement",
            "Engineering Lead",
            "COO",
            "Maintenance Director",
        ],
        common_objections=[
            "We need ISO documentation before PO",
            "Lead times are too long",
            "Your competitor quoted 12% less",
            "We can't change tooling mid-program",
            "Quality issues last batch",
            "CapEx is frozen",
        ],
        key_value_propositions=[
            "Quality consistency",
            "Throughput",
            "Safety",
            "Total cost of ownership",
            "Aftermarket support",
        ],
        industry_terminology=[
            "OEE",
            "Kaizen",
            "Six Sigma",
            "bill of materials",
            "CNC",
            "tooling",
            "PPAP",
            "JIT",
            "scrap rate",
            "downtime",
        ],
        typical_deal_lengths="30–270 days",
        pain_points=[
            "Supply disruptions",
            "Skilled labor",
            "Energy costs",
            "CapEx cycles",
        ],
        competitive_landscape_notes=(
            "Regional suppliers, low-cost imports, and reshoring trends shape decisions."
        ),
        scenario_archetypes=[
            "supplier_audit",
            "cap_ex_pitch",
            "maintenance_contract",
            "quality_escalation",
        ],
        voice_bot_persona_hints=(
            "You are an operations-focused buyer. Focus on specs, lead times, quality metrics, and downtime risk."
        ),
    ),
    "retail_ecommerce": SectorProfile(
        id="retail_ecommerce",
        label="Retail & E-Commerce",
        description="Stores, DTC brands, and omnichannel retail",
        typical_buyer_roles=[
            "Store Manager",
            "E-com Director",
            "Buyer",
            "Brand Founder",
            "Merchandising Lead",
        ],
        common_objections=[
            "Margins are too thin",
            "We need faster fulfillment",
            "Returns are eating us alive",
            "Amazon is undercutting us",
            "We're not adding SKUs this quarter",
            "Show me lift from similar retailers",
        ],
        key_value_propositions=[
            "Conversion",
            "AOV",
            "Inventory turns",
            "Customer experience",
            "Omnichannel consistency",
        ],
        industry_terminology=[
            "SKU",
            "GMV",
            "AOV",
            "shrink",
            "WISMO",
            "3PL",
            "BOPIS",
            "markdown",
            "sell-through",
            "CAC",
        ],
        typical_deal_lengths="14–120 days",
        pain_points=[
            "Seasonality",
            "Ad costs",
            "Inventory risk",
            "Labor scheduling",
        ],
        competitive_landscape_notes=(
            "DTC, marketplaces, and discount channels pressure pricing and loyalty."
        ),
        scenario_archetypes=[
            "wholesale_pitch",
            "platform_demo",
            "promo_negotiation",
            "store_rollout",
        ],
        voice_bot_persona_hints=(
            "You think like a retailer: traffic, conversion, inventory, and promos. Be concrete about numbers."
        ),
    ),
    "education_edtech": SectorProfile(
        id="education_edtech",
        label="Education / EdTech",
        description="K-12, higher ed, corporate L&D, and learning technology",
        typical_buyer_roles=[
            "Superintendent",
            "Principal",
            "IT Director (School)",
            "L&D Manager",
            "Dean",
        ],
        common_objections=[
            "Budget is set for the year",
            "Teachers won't adopt another tool",
            "We need FERPA/COPPA clarity",
            "Pilot must show measurable outcomes",
            "We're standardized on another LMS",
            "Procurement requires three bids",
        ],
        key_value_propositions=[
            "Student outcomes",
            "Teacher time saved",
            "Equity of access",
            "Safety and privacy",
            "Ease of rollout",
        ],
        industry_terminology=[
            "LMS",
            "SIS",
            "FERPA",
            "COPPA",
            "ESSA",
            "PD",
            "MTSS",
            "IEP",
            "seat license",
            "rostering",
        ],
        typical_deal_lengths="60–365 days",
        pain_points=[
            "Long buying cycles",
            "Change management",
            "Equity gaps",
            "Funding uncertainty",
        ],
        competitive_landscape_notes=(
            "District RFPs, consortium buying, and freemium consumer tools influence decisions."
        ),
        scenario_archetypes=[
            "district_pilot",
            "lms_integration",
            "parent_communication",
            "grant_funded_buy",
        ],
        voice_bot_persona_hints=(
            "You balance pedagogy, compliance, and tight budgets. Ask how rollout, training, and outcomes are measured."
        ),
    ),
    "legal_services": SectorProfile(
        id="legal_services",
        label="Legal Services",
        description="Law firms, legal tech, and corporate legal departments",
        typical_buyer_roles=[
            "Managing Partner",
            "General Counsel",
            "Litigation Partner",
            "Legal Ops",
            "Solo Practitioner",
        ],
        common_objections=[
            "We already have outside counsel",
            "Your hourly rate is too high",
            "We need fixed fee options",
            "Conflicts check may be an issue",
            "We're not taking on new matters now",
            "Prove ROI vs our current workflow",
        ],
        key_value_propositions=[
            "Risk reduction",
            "Speed",
            "Specialized expertise",
            "Predictable cost",
            "Trial readiness",
        ],
        industry_terminology=[
            "billable hour",
            "AFAs",
            "e-discovery",
            "privilege",
            "M&A",
            "due diligence",
            "indemnity",
            "litigation hold",
            "outside counsel guidelines",
        ],
        typical_deal_lengths="Ongoing retainers; matters vary widely",
        pain_points=[
            "Rate pressure",
            "Talent retention",
            "Alternative providers",
            "Tech adoption",
        ],
        competitive_landscape_notes=(
            "ALSPs, in-house growth, and legal tech compress traditional models."
        ),
        scenario_archetypes=[
            "new_engagement",
            "rate_review",
            "legaltech_pilot",
            "matter_intake",
        ],
        voice_bot_persona_hints=(
            "You are skeptical, precise, and time-constrained. Ask about conflicts, scope, and outcomes."
        ),
    ),
    "marketing_agencies": SectorProfile(
        id="marketing_agencies",
        label="Marketing & Agencies",
        description="Creative, performance, and full-service marketing firms",
        typical_buyer_roles=[
            "CMO",
            "Growth Lead",
            "Brand Manager",
            "Founder (SMB)",
            "E-com Director",
        ],
        common_objections=[
            "We tried agencies — no ROI",
            "We need performance, not pretty decks",
            "Your retainer is too high",
            "We want to own our data",
            "Can you hit our CAC target?",
            "We're pausing spend this quarter",
        ],
        key_value_propositions=[
            "Pipeline and revenue",
            "Creative velocity",
            "Channel expertise",
            "Attribution",
            "Speed of testing",
        ],
        industry_terminology=[
            "ROAS",
            "CAC",
            "LTV",
            "CTR",
            "CPM",
            "creative fatigue",
            "landing page",
            "brand lift",
            "media mix",
            "UTM",
        ],
        typical_deal_lengths="30–90 days pilots; 6–12 month retainers",
        pain_points=[
            "Attribution distrust",
            "Platform changes",
            "Talent churn",
            "Client concentration",
        ],
        competitive_landscape_notes=(
            "In-house teams, freelancers, and offshore shops compete on price and speed."
        ),
        scenario_archetypes=[
            "pitch_meeting",
            "scope_creep_pushback",
            "performance_review",
            "upsell_retainers",
        ],
        voice_bot_persona_hints=(
            "You want proof, not jargon. Tie recommendations to metrics the business actually tracks."
        ),
    ),
    "construction": SectorProfile(
        id="construction",
        label="Construction",
        description="General contractors, specialty trades, and construction tech",
        typical_buyer_roles=[
            "GC Owner",
            "Project Manager",
            "Estimator",
            "Facilities Director",
            "Developer",
        ],
        common_objections=[
            "Your bid wasn't competitive",
            "We need bonding and insurance certs now",
            "Schedule slip last job",
            "Change orders got out of hand",
            "We're not starting until permits clear",
            "Safety record matters — show EMR",
        ],
        key_value_propositions=[
            "On-time delivery",
            "Safety",
            "Quality",
            "Transparency on change orders",
            "Subcontractor network",
        ],
        industry_terminology=[
            "RFI",
            "submittal",
            "lien",
            "retainage",
            "GC",
            "sub",
            "punch list",
            "CO",
            "schedule of values",
            "OSHA",
        ],
        typical_deal_lengths="Project-based; 30–730+ days",
        pain_points=[
            "Labor shortage",
            "Material costs",
            "Weather delays",
            "Cash flow",
        ],
        competitive_landscape_notes=(
            "Low-bid pressure vs relationship GCs; prefab and tech adoption rising."
        ),
        scenario_archetypes=[
            "bid_defense",
            "precon_meeting",
            "change_order",
            "safety_walk",
        ],
        voice_bot_persona_hints=(
            "You think schedule, budget, and risk. Ask hard questions about subs, safety, and delays."
        ),
    ),
    "automotive": SectorProfile(
        id="automotive",
        label="Automotive",
        description="Dealers, fleets, parts, and mobility services",
        typical_buyer_roles=[
            "Fleet Manager",
            "Dealer Principal",
            "Service Director",
            "Buyer (Commercial Fleet)",
        ],
        common_objections=[
            "Your price is above market",
            "Trade-in offer is too low",
            "We need uptime guarantees",
            "Financing terms aren't competitive",
            "Warranty concerns",
            "Delivery timeline too long",
        ],
        key_value_propositions=[
            "Total cost of ownership",
            "Uptime",
            "Service network",
            "Financing flexibility",
            "Residual value",
        ],
        industry_terminology=[
            "MSRP",
            "APR",
            "TCO",
            "VIN",
            "fleet utilization",
            "PM schedule",
            "OEM",
            "aftermarket",
            "residual",
        ],
        typical_deal_lengths="Same-day to 90 days depending on product",
        pain_points=[
            "Inventory availability",
            "Rate environment",
            "EV transition uncertainty",
            "Parts lead times",
        ],
        competitive_landscape_notes=(
            "Omnichannel buying, EV disruption, and margin compression on traditional sales."
        ),
        scenario_archetypes=[
            "lot_walk",
            "fleet_rfp",
            "service_upsell",
            "trade_negotiation",
        ],
        voice_bot_persona_hints=(
            "You compare options and negotiate on price, trade, financing, and service. Be realistic and specific."
        ),
    ),
    "hospitality_travel": SectorProfile(
        id="hospitality_travel",
        label="Hospitality & Travel",
        description="Hotels, restaurants, travel, and experiences",
        typical_buyer_roles=[
            "Hotel GM",
            "Restaurant Owner",
            "Corporate Travel Manager",
            "Event Planner",
        ],
        common_objections=[
            "Occupancy is uneven — we can't commit",
            "Your commission is too high",
            "We need flexibility on cancellation",
            "Staffing is a nightmare",
            "We're happy with our current vendor",
            "Show comps in our comp set",
        ],
        key_value_propositions=[
            "RevPAR",
            "Guest experience",
            "Labor efficiency",
            "Direct bookings",
            "Loyalty",
        ],
        industry_terminology=[
            "RevPAR",
            "ADR",
            "occupancy",
            "F&B",
            "GDS",
            "OTA",
            "comp set",
            "shoulder season",
            "group rate",
        ],
        typical_deal_lengths="Seasonal contracts; 14–180 days",
        pain_points=[
            "Labor costs",
            "OTA dependency",
            "Macro travel shocks",
            "Maintenance capex",
        ],
        competitive_landscape_notes=(
            "OTAs, short-term rentals, and experience economy reshape demand."
        ),
        scenario_archetypes=[
            "group_sales",
            "ota_negotiation",
            "catering_pitch",
            "corporate_rate",
        ],
        voice_bot_persona_hints=(
            "You think about guests, margins, and seasonality. Push on terms, flexibility, and proof."
        ),
    ),
    "telecommunications": SectorProfile(
        id="telecommunications",
        label="Telecommunications",
        description="Carriers, ISPs, UCaaS, and telecom equipment",
        typical_buyer_roles=[
            "IT Director",
            "Network Engineer",
            "Procurement",
            "CIO",
            "Office Manager (SMB)",
        ],
        common_objections=[
            "Contract lock-in is too long",
            "SLA isn't strong enough",
            "Installation keeps slipping",
            "Hidden fees showed up on the bill",
            "We need better support",
            "Security review failed last vendor",
        ],
        key_value_propositions=[
            "Reliability",
            "Security",
            "Coverage",
            "Cost predictability",
            "Support quality",
        ],
        industry_terminology=[
            "SLA",
            "MRC",
            "NRC",
            "SD-WAN",
            "SIP trunking",
            "UCaaS",
            "CCaaS",
            "latency",
            "uptime",
            "fiber",
        ],
        typical_deal_lengths="30–180 days",
        pain_points=[
            "Legacy infrastructure",
            "Security requirements",
            "Multi-site complexity",
            "Vendor sprawl",
        ],
        competitive_landscape_notes=(
            "Cloud communications, fiber overbuilds, and security bundling drive switching."
        ),
        scenario_archetypes=[
            "renewal_negotiation",
            "sla_review",
            "migration_plan",
            "SMB_bundle",
        ],
        voice_bot_persona_hints=(
            "You care about uptime, security, and billing clarity. Ask about SLAs, support, and migration risk."
        ),
    ),
    "other": SectorProfile(
        id="other",
        label="Other / Custom",
        description="Custom sector defined by the organization",
        typical_buyer_roles=[],
        common_objections=[],
        key_value_propositions=[],
        industry_terminology=[],
        typical_deal_lengths="Unknown",
        pain_points=[],
        competitive_landscape_notes="",
        scenario_archetypes=[],
        voice_bot_persona_hints="",
    ),
}


def _parse_sector_id(raw: str) -> Tuple[str, str]:
    s = (raw or "").strip()
    if not s:
        return "other", ""
    if s.lower().startswith("other:"):
        return "other", s.split(":", 1)[-1].strip()
    return s, ""


def sector_label_for_session_metadata(org_sector_id: str) -> str:
    """Human-readable sector label for training session metadata / UI."""
    key, custom_label = _parse_sector_id(org_sector_id)
    profile = SECTOR_REGISTRY.get(key) or SECTOR_REGISTRY["other"]
    if key == "other" and custom_label:
        return custom_label
    return profile.label


_INDUSTRY_PHRASE_TO_SECTOR: Dict[str, str] = {
    "real estate": "real_estate",
    "saas": "saas_b2b",
    "b2b saas": "saas_b2b",
    "software": "saas_b2b",
    "financial": "financial_services",
    "banking": "financial_services",
    "fintech": "financial_services",
    "healthcare": "healthcare",
    "health care": "healthcare",
    "insurance": "insurance",
    "recruit": "recruitment_staffing",
    "staffing": "recruitment_staffing",
    "logistics": "logistics_supply_chain",
    "supply chain": "logistics_supply_chain",
    "freight": "logistics_supply_chain",
    "manufacturing": "manufacturing",
    "retail": "retail_ecommerce",
    "e-commerce": "retail_ecommerce",
    "ecommerce": "retail_ecommerce",
    "education": "education_edtech",
    "edtech": "education_edtech",
    "legal": "legal_services",
    "law firm": "legal_services",
    "marketing agency": "marketing_agencies",
    "agency": "marketing_agencies",
    "construction": "construction",
    "automotive": "automotive",
    "auto ": "automotive",
    "hospitality": "hospitality_travel",
    "hotel": "hospitality_travel",
    "travel": "hospitality_travel",
    "telecom": "telecommunications",
    "telecommunications": "telecommunications",
}


def infer_sector_id_from_industry_text(industry: Optional[str]) -> Optional[str]:
    """Best-effort map legacy free-text industry → registry id when sector_id is unset."""
    if not industry or not str(industry).strip():
        return None
    low = industry.lower().strip()
    # Longer phrases first
    for phrase in sorted(_INDUSTRY_PHRASE_TO_SECTOR.keys(), key=len, reverse=True):
        if phrase in low:
            return _INDUSTRY_PHRASE_TO_SECTOR[phrase]
    return None


def get_sector_context_injection(org_sector_id: str, company_dna: Dict[str, Any]) -> str:
    """
    Build a block of industry context for LLM system prompts (voice / scenarios).
    Merges registry profile with optional Company DNA lists when profile fields are empty.
    """
    key, custom_label = _parse_sector_id(org_sector_id)
    profile = SECTOR_REGISTRY.get(key) or SECTOR_REGISTRY["other"]

    custom_terminology = company_dna.get("custom_terminology") or []
    if not isinstance(custom_terminology, list):
        custom_terminology = []

    custom_objections = (
        company_dna.get("known_objections") or company_dna.get("common_objections") or []
    )
    if not isinstance(custom_objections, list):
        custom_objections = [str(custom_objections)]

    objections: List[str] = (
        list(profile.common_objections) if profile.common_objections else list(custom_objections)
    )
    terminology: List[str] = (
        list(profile.industry_terminology)
        if profile.industry_terminology
        else list(custom_terminology)
    )

    objections = [str(x) for x in objections if str(x).strip()]
    terminology = [str(x) for x in terminology if str(x).strip()]

    label = profile.label
    if key == "other" and custom_label:
        label = custom_label if custom_label else "Custom industry"

    hints = (profile.voice_bot_persona_hints or "").strip()
    if key == "other" and custom_label:
        hints = f"You operate in the {custom_label} space. Use domain-appropriate language and realistic buyer concerns."

    roles = [str(x) for x in profile.typical_buyer_roles[:3] if str(x).strip()]
    pain = [str(x) for x in profile.pain_points[:3] if str(x).strip()]

    objections_preview = "; ".join(objections[:5]) if objections else "—"
    terms_preview = ", ".join(terminology[:10]) if terminology else "—"
    roles_txt = ", ".join(roles) if roles else "a realistic buyer or stakeholder in this industry"
    pain_txt = "; ".join(pain) if pain else "typical market pressures"

    deal_len = profile.typical_deal_lengths or "Varies"

    parts = [
        "INDUSTRY SECTOR CONTEXT:",
        f"You are operating in the {label} sector.",
        f"Your role as the customer involves: {roles_txt}.",
        f"Common objections you may raise: {objections_preview}.",
        f"Industry terminology you understand and use naturally: {terms_preview}.",
    ]
    if hints:
        parts.append(hints)
    parts.append(f"Deal context: Typical sales cycles in this sector are {deal_len}.")
    parts.append(f"Pain points you may express: {pain_txt}.")

    return "\n".join(parts).strip()
