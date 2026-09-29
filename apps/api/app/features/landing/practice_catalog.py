"""Industry names for the public practice call. Scenarios are written per domain."""

from __future__ import annotations

import re

# Names only. A visitor who does not see theirs types one, and scenarios are generated for it.
DOMAIN_NAMES: tuple[str, ...] = (
    "Accounting",
    "Advertising",
    "Aerospace",
    "Agriculture",
    "Airlines",
    "Apparel",
    "Architecture",
    "Auto dealers",
    "Auto repair",
    "Banking",
    "Beauty",
    "Biotech",
    "Broadcasting",
    "Building materials",
    "Car sales",
    "Chemicals",
    "Childcare",
    "Cleaning services",
    "Commercial real estate",
    "Construction",
    "Consulting",
    "Consumer electronics",
    "Cosmetics",
    "Credit unions",
    "Cybersecurity",
    "Dental",
    "E-commerce",
    "Education",
    "Elder care",
    "Electrical",
    "Energy",
    "Engineering",
    "Events",
    "Farm equipment",
    "Financial advisory",
    "Fitness",
    "Food and beverage",
    "Freight",
    "Furniture",
    "Government contracting",
    "Grocery",
    "Healthcare",
    "Home services",
    "Hospitality",
    "Hotels",
    "HR software",
    "HVAC",
    "Industrial equipment",
    "Insurance",
    "IT services",
    "Jewelry",
    "Landscaping",
    "Legal",
    "Logistics",
    "Manufacturing",
    "Marine",
    "Marketing agencies",
    "Medical devices",
    "Mining",
    "Mortgage",
    "Nonprofits",
    "Oil and gas",
    "Packaging",
    "Payroll",
    "Pest control",
    "Pet care",
    "Pharmaceuticals",
    "Plumbing",
    "Printing",
    "Private equity",
    "Property management",
    "Publishing",
    "Real estate",
    "Recruiting",
    "Renewable energy",
    "Restaurants",
    "Retail",
    "Roofing",
    "SaaS",
    "Security services",
    "Senior living",
    "Shipping",
    "Solar",
    "Sports",
    "Staffing",
    "Telecom",
    "Textiles",
    "Travel",
    "Trucking",
    "Utilities",
    "Veterinary",
    "Warehousing",
    "Waste management",
    "Wealth management",
    "Wholesale",
    "Wine and spirits",
)


def slugify(label: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (label or "").strip().lower()).strip("-")
    return slug[:48] or "custom"


def find_domain(domain_id: str) -> tuple[str, str] | None:
    key = (domain_id or "").strip().lower()
    for label in DOMAIN_NAMES:
        if slugify(label) == key:
            return slugify(label), label
    return None


def public_catalog() -> dict:
    return {
        "domains": [{"id": slugify(label), "label": label} for label in DOMAIN_NAMES],
    }
