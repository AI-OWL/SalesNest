"""
Power-Up Shop API — Complete Implementation
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.features.gamification.data import GamificationData
from app.features.gamification.engine import GamificationEngine
from app.models import UserGamification

logger = logging.getLogger(__name__)
router = APIRouter()

# ─── Full catalog (9 items) ───────────────────────────────────────────────────
CATALOG: Dict[str, Dict[str, Any]] = {
    "streak_freeze": {
        "id": "streak_freeze",
        "name": "Streak Freeze",
        "description": "Automatically protects your streak for 1 missed day. Applied automatically when you miss.",
        "category": "protection",
        "xp_cost": 200,
        "max_holdable": 3,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "❄️",
        "badge_label": "Most popular",
        "badge_color": "blue",
        "sort_order": 1,
    },
    "grace_day": {
        "id": "grace_day",
        "name": "Grace Day",
        "description": "Restore a streak that was broken within the last 24 hours. One-time use per 7 days.",
        "category": "protection",
        "xp_cost": 100,
        "max_holdable": 1,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "🛡️",
        "badge_label": None,
        "badge_color": None,
        "sort_order": 2,
    },
    "xp_booster_1h": {
        "id": "xp_booster_1h",
        "name": "XP Booster (1hr)",
        "description": "Earn 2× XP on all calls for the next 60 minutes. Activate from your inventory.",
        "category": "boost",
        "xp_cost": 150,
        "max_holdable": 3,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "⚡",
        "badge_label": "Popular",
        "badge_color": "gold",
        "sort_order": 3,
    },
    "persona_hint": {
        "id": "persona_hint",
        "name": "Persona Hint",
        "description": "Reveals the persona's single biggest weakness before your call starts. Use wisely.",
        "category": "training",
        "xp_cost": 75,
        "max_holdable": 5,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "💡",
        "badge_label": None,
        "badge_color": None,
        "sort_order": 4,
    },
    "difficulty_drop": {
        "id": "difficulty_drop",
        "name": "Difficulty Reset",
        "description": "Resets a call to Level 1 difficulty for safe practice without affecting your streak.",
        "category": "training",
        "xp_cost": 50,
        "max_holdable": 5,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "🔄",
        "badge_label": "Best value",
        "badge_color": "green",
        "sort_order": 5,
    },
    "battle_ticket": {
        "id": "battle_ticket",
        "name": "Battle Ticket",
        "description": "Enter a battle challenge without needing a direct teammate invitation.",
        "category": "social",
        "xp_cost": 100,
        "max_holdable": 3,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "⚔️",
        "badge_label": None,
        "badge_color": None,
        "sort_order": 6,
    },
    "leaderboard_boost": {
        "id": "leaderboard_boost",
        "name": "Visibility Boost",
        "description": "Your leaderboard row glows gold for 24 hours. Stand out to managers and peers.",
        "category": "social",
        "xp_cost": 300,
        "max_holdable": 1,
        "is_permanent": False,
        "requires_streak": 0,
        "icon_emoji": "🏆",
        "badge_label": None,
        "badge_color": None,
        "sort_order": 7,
    },
    "gold_frame": {
        "id": "gold_frame",
        "name": "Gold Frame",
        "description": "Permanent gold animated border around your avatar. Shown everywhere in the app.",
        "category": "cosmetic",
        "xp_cost": 500,
        "max_holdable": 1,
        "is_permanent": True,
        "requires_streak": 0,
        "icon_emoji": "🥇",
        "badge_label": "Permanent",
        "badge_color": "gold",
        "sort_order": 8,
    },
    "fire_frame": {
        "id": "fire_frame",
        "name": "Fire Frame",
        "description": "Animated flame border around your avatar. Requires a 30-day streak to unlock.",
        "category": "cosmetic",
        "xp_cost": 800,
        "max_holdable": 1,
        "is_permanent": True,
        "requires_streak": 30,
        "icon_emoji": "🔥",
        "badge_label": "Legendary",
        "badge_color": "red",
        "sort_order": 9,
    },
}

# ─── In-memory stores (survives process lifetime; migrate to DB for persistence) ─
_inventory: Dict[str, Dict[str, int]] = {}           # user_id → {powerup_id: qty}
_active_effects: Dict[str, Dict[str, Any]] = {}       # user_id → {effect_type: {expires_at, ...}}
_tx_log: List[Dict[str, Any]] = []                    # append-only transaction log


def _get_user_id(current_user: Any) -> str:
    return current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)


def _get_inventory(user_id: str) -> Dict[str, int]:
    return _inventory.get(user_id, {})


def _get_xp_and_streak(user_id: str) -> tuple[int, int]:
    """Return (xp_total, streak_current) from DB."""
    with get_db_session() as db:
        gam = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
        if not gam:
            return 0, 0
        return int(gam.xp_total or 0), int(gam.streak_current or 0)


def _clean_effects(user_id: str) -> Dict[str, Any]:
    """Remove expired effects and return the active ones."""
    effects = _active_effects.get(user_id, {})
    now = datetime.now(timezone.utc)
    active = {
        k: v for k, v in effects.items()
        if datetime.fromisoformat(v["expires_at"]) > now
    }
    _active_effects[user_id] = active
    return active


def _format_effects(user_id: str) -> List[Dict[str, Any]]:
    active = _clean_effects(user_id)
    now = datetime.now(timezone.utc)
    result = []
    for effect_type, data in active.items():
        expires = datetime.fromisoformat(data["expires_at"])
        secs = max(0, int((expires - now).total_seconds()))
        result.append({
            "powerup_id": data.get("powerup_id", effect_type),
            "effect_type": effect_type,
            "effect_value": data.get("effect_value", {}),
            "expires_at": data["expires_at"],
            "seconds_remaining": secs,
        })
    return result


# ─── Public helper functions used by other modules ────────────────────────────

def get_xp_multiplier(user_id: str) -> float:
    """Return XP multiplier (1.0 default, 2.0 if booster active)."""
    active = _clean_effects(user_id)
    boost = active.get("xp_multiplier")
    if not boost:
        return 1.0
    return float(boost.get("effect_value", {}).get("multiplier", 1.0))


def consume_streak_freeze(user_id: str) -> bool:
    """
    If user has an active streak_freeze effect, consume it and return True.
    Called by gamification engine before breaking a streak.
    """
    active = _clean_effects(user_id)
    if "streak_freeze" not in active:
        return False
    # Consume the active freeze effect
    del _active_effects[user_id]["streak_freeze"]
    # Also decrement inventory if they have stock
    inv = _inventory.get(user_id, {})
    if inv.get("streak_freeze", 0) > 0:
        _inventory[user_id]["streak_freeze"] = inv["streak_freeze"] - 1
    # Log usage
    _tx_log.append({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "powerup_id": "streak_freeze",
        "action": "use",
        "xp_spent": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return True


# ─── DTOs ─────────────────────────────────────────────────────────────────────

class CatalogItem(BaseModel):
    id: str
    name: str
    description: str
    category: str
    xp_cost: int
    max_holdable: int
    is_permanent: bool
    requires_streak: int
    icon_emoji: str
    badge_label: Optional[str]
    owned: int
    can_afford: bool
    is_maxed: bool
    is_locked: bool
    sort_order: int


class CatalogResponse(BaseModel):
    xp: int
    streak: int
    items: List[CatalogItem]
    active_effects: List[Dict[str, Any]]


class PurchaseRequest(BaseModel):
    powerup_id: str


class UseRequest(BaseModel):
    powerup_id: str
    context: Optional[Dict[str, Any]] = None


class InventoryItemOut(BaseModel):
    powerup_id: str
    name: str
    description: str
    icon_emoji: str
    category: str
    quantity: int
    is_permanent: bool
    can_use: bool


class InventoryResponse(BaseModel):
    items: List[InventoryItemOut]
    active_effects: List[Dict[str, Any]]


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.get("/shop/catalog", response_model=CatalogResponse)
async def get_catalog(current_user=Depends(get_current_user)):
    """Return all active power-ups with user inventory counts and affordability."""
    user_id = _get_user_id(current_user)
    user_xp, user_streak = _get_xp_and_streak(user_id)
    inv = _get_inventory(user_id)
    active_effects = _format_effects(user_id)

    items = []
    for pu in sorted(CATALOG.values(), key=lambda x: x["sort_order"]):
        owned = inv.get(pu["id"], 0)
        items.append(CatalogItem(
            id=pu["id"],
            name=pu["name"],
            description=pu["description"],
            category=pu["category"],
            xp_cost=pu["xp_cost"],
            max_holdable=pu["max_holdable"],
            is_permanent=pu["is_permanent"],
            requires_streak=pu["requires_streak"],
            icon_emoji=pu["icon_emoji"],
            badge_label=pu.get("badge_label"),
            owned=owned,
            can_afford=user_xp >= pu["xp_cost"],
            is_maxed=owned >= pu["max_holdable"],
            is_locked=user_streak < pu["requires_streak"],
            sort_order=pu["sort_order"],
        ))

    return CatalogResponse(
        xp=user_xp,
        streak=user_streak,
        items=items,
        active_effects=active_effects,
    )


@router.post("/shop/purchase")
async def purchase_powerup(body: PurchaseRequest, current_user=Depends(get_current_user)):
    """
    Atomically deduct XP via ledger event and add item to inventory.
    """
    user_id = _get_user_id(current_user)
    pu = CATALOG.get(body.powerup_id)
    if not pu:
        raise HTTPException(status_code=404, detail={"error": "item_not_found"})

    user_xp, user_streak = _get_xp_and_streak(user_id)
    inv = _get_inventory(user_id)
    owned = inv.get(pu["id"], 0)

    # Validations
    if user_xp < pu["xp_cost"]:
        raise HTTPException(status_code=400, detail={
            "error": "insufficient_xp",
            "message": f"You need {pu['xp_cost']} XP but have {user_xp}",
        })
    if owned >= pu["max_holdable"]:
        raise HTTPException(status_code=400, detail={
            "error": "max_owned",
            "message": f"You already own the maximum ({pu['max_holdable']})",
        })
    if user_streak < pu["requires_streak"]:
        raise HTTPException(status_code=400, detail={
            "error": "streak_required",
            "message": f"Requires a {pu['requires_streak']}-day streak",
        })

    # Deduct XP via ledger (negative event) so recompute stays consistent
    event_key = f"shop_purchase:{pu['id']}:{uuid.uuid4()}"
    gam_data = GamificationData()
    gam_data.upsert_xp_event(
        user_id=user_id,
        event_key=event_key,
        event_type="shop",
        source_type="shop",
        source_id=pu["id"],
        xp_amount=-pu["xp_cost"],
        metadata={"powerup_id": pu["id"], "powerup_name": pu["name"]},
    )

    # Recompute xp_total from ledger
    engine = GamificationEngine()
    engine._recompute_and_persist_level(user_id)

    # Update in-memory inventory
    if user_id not in _inventory:
        _inventory[user_id] = {}
    _inventory[user_id][pu["id"]] = owned + 1
    new_qty = _inventory[user_id][pu["id"]]

    # Log transaction
    tx_id = str(uuid.uuid4())
    _tx_log.append({
        "id": tx_id,
        "user_id": user_id,
        "powerup_id": pu["id"],
        "powerup_name": pu["name"],
        "icon_emoji": pu["icon_emoji"],
        "action": "purchase",
        "xp_spent": pu["xp_cost"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    # Fetch updated XP
    new_xp, _ = _get_xp_and_streak(user_id)

    return {
        "success": True,
        "new_xp": new_xp,
        "new_inventory_count": new_qty,
        "item": {
            "id": pu["id"],
            "name": pu["name"],
            "icon_emoji": pu["icon_emoji"],
        },
    }


@router.post("/shop/use")
async def use_powerup(body: UseRequest, current_user=Depends(get_current_user)):
    """Consume an item from inventory and activate its effect."""
    user_id = _get_user_id(current_user)
    pu = CATALOG.get(body.powerup_id)
    if not pu:
        raise HTTPException(status_code=404, detail={"error": "item_not_found"})

    inv = _get_inventory(user_id)
    owned = inv.get(pu["id"], 0)
    if owned < 1:
        raise HTTPException(status_code=400, detail={
            "error": "not_owned",
            "message": "You don't own this item",
        })

    now = datetime.now(timezone.utc)
    effect_result: Dict[str, Any] = {}

    if body.powerup_id == "xp_booster_1h":
        active = _clean_effects(user_id)
        existing = active.get("xp_multiplier")
        if existing and datetime.fromisoformat(existing["expires_at"]) > now:
            # Extend instead of stacking
            new_exp = datetime.fromisoformat(existing["expires_at"]) + timedelta(hours=1)
        else:
            new_exp = now + timedelta(hours=1)
        if user_id not in _active_effects:
            _active_effects[user_id] = {}
        _active_effects[user_id]["xp_multiplier"] = {
            "powerup_id": "xp_booster_1h",
            "effect_value": {"multiplier": 2},
            "expires_at": new_exp.isoformat(),
        }
        secs = int((new_exp - now).total_seconds())
        effect_result = {"type": "xp_multiplier", "expires_at": new_exp.isoformat(), "seconds_remaining": secs}

    elif body.powerup_id == "streak_freeze":
        expires = now + timedelta(days=7)
        if user_id not in _active_effects:
            _active_effects[user_id] = {}
        _active_effects[user_id]["streak_freeze"] = {
            "powerup_id": "streak_freeze",
            "effect_value": {},
            "expires_at": expires.isoformat(),
        }
        effect_result = {"type": "streak_freeze", "expires_at": expires.isoformat()}

    elif body.powerup_id == "leaderboard_boost":
        expires = now + timedelta(hours=24)
        if user_id not in _active_effects:
            _active_effects[user_id] = {}
        _active_effects[user_id]["leaderboard_glow"] = {
            "powerup_id": "leaderboard_boost",
            "effect_value": {},
            "expires_at": expires.isoformat(),
        }
        secs = int((expires - now).total_seconds())
        effect_result = {"type": "leaderboard_glow", "expires_at": expires.isoformat(), "seconds_remaining": secs}

    elif body.powerup_id == "persona_hint":
        # Return immediate data — hint is caller-provided via context
        hint = "Focus on building trust and addressing objections early."
        if body.context and body.context.get("persona_weakness"):
            hint = body.context["persona_weakness"]
        effect_result = {"type": "persona_hint", "data": {"hint": hint}}

    elif body.powerup_id == "difficulty_drop":
        call_id = (body.context or {}).get("call_id", "")
        effect_result = {"type": "difficulty_drop", "data": {"call_id": call_id, "difficulty": 1}}

    elif body.powerup_id == "grace_day":
        effect_result = {"type": "grace_day", "data": {"message": "Streak restored!"}}

    else:
        effect_result = {"type": body.powerup_id}

    # Consume from inventory (permanent items don't get consumed)
    if not pu.get("is_permanent"):
        _inventory[user_id][pu["id"]] = owned - 1
    new_qty = _inventory[user_id][pu["id"]]

    # Log transaction
    _tx_log.append({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "powerup_id": pu["id"],
        "powerup_name": pu["name"],
        "icon_emoji": pu["icon_emoji"],
        "action": "use",
        "xp_spent": 0,
        "created_at": now.isoformat(),
    })

    return {
        "success": True,
        "effect": effect_result,
        "new_inventory_count": new_qty,
    }


@router.get("/shop/inventory", response_model=InventoryResponse)
async def get_inventory(current_user=Depends(get_current_user)):
    """Return user's full inventory with item details and active effects."""
    user_id = _get_user_id(current_user)
    inv = _get_inventory(user_id)
    active_effects = _format_effects(user_id)

    active_effect_types = {e["effect_type"] for e in active_effects}

    items = []
    for pid, qty in inv.items():
        if qty <= 0 or pid not in CATALOG:
            continue
        pu = CATALOG[pid]
        # Determine can_use
        if pid == "xp_booster_1h":
            can_use = "xp_multiplier" not in active_effect_types
        elif pid == "streak_freeze":
            can_use = "streak_freeze" not in active_effect_types
        elif pid == "leaderboard_boost":
            can_use = "leaderboard_glow" not in active_effect_types
        else:
            can_use = True

        items.append(InventoryItemOut(
            powerup_id=pid,
            name=pu["name"],
            description=pu["description"],
            icon_emoji=pu["icon_emoji"],
            category=pu["category"],
            quantity=qty,
            is_permanent=pu["is_permanent"],
            can_use=can_use,
        ))

    return InventoryResponse(items=items, active_effects=active_effects)


@router.get("/shop/history")
async def get_history(
    current_user=Depends(get_current_user),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    """Return purchase/use history for the user."""
    user_id = _get_user_id(current_user)
    user_txs = [t for t in reversed(_tx_log) if t["user_id"] == user_id]
    total = len(user_txs)
    page = user_txs[offset: offset + limit]
    return {"transactions": page, "total": total}
