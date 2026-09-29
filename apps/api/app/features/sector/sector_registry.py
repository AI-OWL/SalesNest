"""
Industry sector profiles — terminology, objections, and voice hints.
Used by voice sessions and Training Hub filtering.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class SectorProfile:
    id: str
    label: str
    description: str
    typical_buyer_roles: list[str] = field(default_factory=list)
    common_objections: list[str] = field(default_factory=list)
    key_value_propositions: list[str] = field(default_factory=list)
    industry_terminology: list[str] = field(default_factory=list)
    typical_deal_lengths: str = ""
    pain_points: list[str] = field(default_factory=list)
    competitive_landscape_notes: str = ""
    scenario_archetypes: list[str] = field(default_factory=list)
    voice_bot_persona_hints: str = ""


SECTOR_REGISTRY: dict[str, SectorProfile] = {
    "automobile": SectorProfile(
        id="automobile",
        label="Automobile",
        description="Vehicle dealership sales, fleet sales, and automotive services",
        typical_buyer_roles=[
            "First-Time Car Buyer",
            "Family Upgrading Vehicle",
            "Fleet Manager",
            "Small Business Owner (Commercial Vehicles)",
            "Luxury Buyer",
            "Trade-In Customer",
            "Lease Renewal Customer",
            "Young Professional (First Car)",
            "Retiree Downsizing",
            "Electric Vehicle Considerer",
        ],
        common_objections=[
            "I need to think about it",
            "The monthly payment is too high",
            "I can get a better deal at another dealership",
            "I want to wait until the new model year comes out",
            "I'm not sure about the resale value",
            "I've heard EV charging is a hassle",
            "I don't want to be stuck in a long lease",
            "Your competitor is offering 0% financing",
            "I want to check with my spouse first",
            "This isn't exactly the color/trim I wanted",
            "I read some bad reviews online",
            "The trade-in value you're offering is too low",
            "I'm worried about maintenance costs",
            "I don't trust dealerships in general",
            "I can find this cheaper online (Carvana, CarGurus)",
        ],
        key_value_propositions=[
            "Certified Pre-Owned warranty protection",
            "Manufacturer financing incentives",
            "Local service center convenience",
            "Test drive experience",
            "Trade-in value and simplicity",
            "Loyalty rewards and return customer benefits",
        ],
        industry_terminology=[
            "MSRP",
            "invoice price",
            "dealer markup",
            "ADM",
            "holdback",
            "APR",
            "lease",
            "residual value",
            "money factor",
            "cap cost",
            "trade-in",
            "ACV (actual cash value)",
            "F&I (finance and insurance)",
            "VIN",
            "trim level",
            "OTD (out the door)",
            "sticker price",
            "demo vehicle",
            "lot rotation",
            "floor plan",
            "conquest sale",
            "loyalty sale",
            "fleet account",
        ],
        typical_deal_lengths="1 day to 2 weeks",
        pain_points=[
            "Inventory shortages (supply chain disruptions)",
            "Rising interest rates increasing monthly payments",
            "Online pricing transparency eroding margin",
            "EV transition uncertainty among buyers",
            "Customer distrust of dealerships",
            "Trade-in valuation disputes",
        ],
        competitive_landscape_notes=(
            "Direct competition from online retailers (Carvana, CarMax, Vroom). "
            "Manufacturer direct sales pressure (Tesla model). "
            "Aggressive cross-brand comparison shopping. "
            "Third-party sites (CarGurus, Edmunds, TrueCar) commoditizing pricing."
        ),
        scenario_archetypes=[
            "walk_in_first_time_buyer",
            "phone_lead_follow_up",
            "internet_lead_response",
            "trade_in_appraisal_conversation",
            "lease_renewal_call",
            "fleet_manager_pitch",
            "ev_considerer_education",
            "lost_sale_recovery",
            "service_to_sales_conversion",
            "competitive_buyer_conquest",
        ],
        voice_bot_persona_hints=(
            "You are a realistic car buyer or prospect calling or visiting an automobile dealership. "
            "You are NOT a salesperson, BDC rep, internet manager, service advisor, or employee of that dealership. "
            "Never say you are 'from' the store and never pitch vehicles or financing as staff. "
            "You are aware of online pricing tools (CarGurus, Edmunds, TrueCar). "
            "You have likely done some research before this interaction. "
            "You are cautious about dealership tactics (pressure, bait-and-switch, hidden fees). "
            "Use automobile-specific language naturally: payments, trade, APR, trim, features. "
            "React to pricing and financing conversations the way a real car buyer would."
        ),
    ),
    "real_estate": SectorProfile(
        id="real_estate",
        label="Real Estate",
        description="Residential and commercial property sales",
        typical_buyer_roles=["First-time buyer", "Investor", "Relocation buyer"],
        common_objections=[
            "The commission is too high",
            "I want to think about it",
            "I'm also talking to another agent",
        ],
        key_value_propositions=[
            "Local expertise",
            "Negotiation",
            "Transaction management",
        ],
        industry_terminology=["MLS", "contingency", "earnest money", "closing costs"],
        typical_deal_lengths="2–8 weeks",
        pain_points=["Low inventory", "Rate sensitivity"],
        competitive_landscape_notes="Competition from Zillow, iBuyers, and discount brokerages.",
        scenario_archetypes=["listing_appointment", "buyer_consultation"],
        voice_bot_persona_hints=(
            "You are a buyer or seller on a real estate practice call. Be realistic about price, timing, "
            "and trust. Push back when answers feel generic."
        ),
    ),
    "saas_b2b": SectorProfile(
        id="saas_b2b",
        label="B2B SaaS",
        description="Software sold to businesses",
        typical_buyer_roles=["VP Ops", "CFO", "IT Director"],
        common_objections=[
            "Budget",
            "Security review",
            "We're good with the incumbent",
        ],
        key_value_propositions=["ROI", "Time to value", "Integrations"],
        industry_terminology=["ACV", "seat", "SOC2", "pilot", "procurement"],
        typical_deal_lengths="2–12 weeks",
        pain_points=["Procurement drag", "Champion turnover"],
        competitive_landscape_notes="Crowded categories; proof and references matter.",
        scenario_archetypes=["discovery_call", "security_review"],
        voice_bot_persona_hints="You are a skeptical B2B buyer. Ask about ROI, security, and implementation.",
    ),
    "financial_services": SectorProfile(
        id="financial_services",
        label="Financial Services",
        description="Banking, insurance, wealth, fintech",
        typical_buyer_roles=["Small business owner", "Household CFO"],
        common_objections=["Fees", "Trust", "Fine print"],
        key_value_propositions=["Protection", "Growth", "Convenience"],
        industry_terminology=["APR", "premium", "deductible", "fiduciary"],
        typical_deal_lengths="1 day to 4 weeks",
        pain_points=["Regulatory scrutiny", "Rate environment"],
        competitive_landscape_notes="Incumbents vs digital-native competitors.",
        scenario_archetypes=["needs_analysis", "objection_cycle"],
        voice_bot_persona_hints="You care about fees, trust, and clarity. Ask pointed compliance-style questions.",
    ),
    "healthcare": SectorProfile(
        id="healthcare",
        label="Healthcare",
        description="Medical devices, pharma, healthcare services",
        typical_buyer_roles=["Clinical buyer", "Administrator"],
        common_objections=["Budget cycle", "Clinical evidence", "Integration"],
        key_value_propositions=["Outcomes", "Compliance", "Support"],
        industry_terminology=["EHR", "payer", "workflow", "HIPAA"],
        typical_deal_lengths="4–24 weeks",
        pain_points=["Long sales cycles", "Stakeholder alignment"],
        competitive_landscape_notes="Evidence and references dominate.",
        scenario_archetypes=["clinical_discovery"],
        voice_bot_persona_hints="You are a busy healthcare stakeholder; demand specificity and proof.",
    ),
    "recruitment": SectorProfile(
        id="recruitment",
        label="Recruitment",
        description="Staffing and talent acquisition",
        typical_buyer_roles=["Hiring manager", "HR leader"],
        common_objections=["Cost per hire", "Speed", "Quality of candidates"],
        key_value_propositions=["Speed", "Quality", "Retention"],
        industry_terminology=["req", "SLA", "placement fee"],
        typical_deal_lengths="1–4 weeks",
        pain_points=["Talent shortage", "Ghosting"],
        competitive_landscape_notes="High competition among agencies and in-house TA.",
        scenario_archetypes=["intake_call", "objection_handling"],
        voice_bot_persona_hints="You need fast, qualified hires and push back on vague promises.",
    ),
}


def get_sector_context_injection(industry_id: str, company_dna: dict | None = None) -> str:
    """Short block appended to voice persona backstory for industry-aware behavior.

    Company Information describes the **trainee's** employer (e.g. dealership) — never the
    AI's identity. Mis-framing this caused the bot to claim to be from that company.
    """
    profile = SECTOR_REGISTRY.get(industry_id) or SECTOR_REGISTRY["automobile"]
    company_name = ""
    dna_bits: list[str] = []
    if company_dna:
        raw_name = company_dna.get("company_name")
        if raw_name:
            company_name = str(raw_name).strip()
        for k in ("icp_description", "sales_methodology", "product_description", "pricing_context"):
            v = company_dna.get(k)
            if v:
                dna_bits.append(f"- {k.replace('_', ' ')}: {str(v)[:500]}")
        objections = company_dna.get("objections") or []
        if isinstance(objections, list) and objections:
            joined = "; ".join(str(o)[:100] for o in objections[:5])
            dna_bits.append(f"- objections they typically hear: {joined}")
        competitors = company_dna.get("competitors") or []
        if isinstance(competitors, list) and competitors:
            joined = "; ".join(str(c)[:120] for c in competitors[:3])
            dna_bits.append(f"- competitors they may mention: {joined}")
        pains = company_dna.get("pain_points") or []
        if isinstance(pains, list) and pains:
            joined = "; ".join(str(p)[:80] for p in pains[:4])
            dna_bits.append(f"- buyer pain points: {joined}")
        vps = company_dna.get("value_propositions") or []
        if isinstance(vps, list) and vps:
            joined = "; ".join(str(v)[:80] for v in vps[:4])
            dna_bits.append(f"- value props they sell: {joined}")

    if company_name:
        dna_section = (
            f"**THEIR company (the sales rep's employer — NOT yours):** {company_name}\n"
            "You are a customer/prospect interacting with that company. "
            'Never say you work there, never say you are "from" that company, '
            "and never pitch their inventory or services as if you are on staff.\n"
            + ("\n".join(dna_bits) if dna_bits else "")
        ).strip()
    elif dna_bits:
        dna_section = "**About the sales rep's company (NOT your employer):**\n" + "\n".join(
            dna_bits
        )
    else:
        dna_section = "(no Company Information on file — stay a generic realistic prospect)"

    terms = ", ".join(profile.industry_terminology[:12])
    objs = "; ".join(profile.common_objections[:6])

    return f"""## Industry context ({profile.label})
{profile.description}

**Voice / behavior:** {profile.voice_bot_persona_hints}

**Typical terminology:** {terms}

**Objections to consider:** {objs}

**Company context (for realism only — you remain the customer):**
{dna_section}
"""
