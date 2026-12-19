"""The outfit engine. Rules, not AI: pick a template, fill its slots, score the colours, keep the best.

Every kind of suggestion (general, per item, per occasion, per weather) is the same engine with
different filters going in, so a new kind means a new Request field, not a new engine.
"""

import itertools
import random
from dataclasses import dataclass, field
from datetime import date

from app.features.closet.models import Item
from app.infra.weather import Weather

# shortcut: slots come from the built-in section names; items in a user's own sections are left out
# of suggestions. Give sections a slot column if people want their custom sections in outfits.
SLOTS = {
    "Tops": "top",
    "Bottoms": "bottom",
    "Dresses": "dress",
    "Shoes": "shoes",
    "Coats and jackets": "coat",
    "Bags": "bag",
    "Jewelry": "jewelry",
    "Accessories": "jewelry",
}
CORES = [("top", "bottom"), ("dress",)]  # what makes an outfit; shoes, coat, bag and jewelry are extras
EXTRAS = ["shoes", "coat", "bag", "jewelry"]

NEUTRAL = {"black", "white", "grey", "beige", "navy", "brown", "silver", "gold"}
WARM = {"red", "orange", "yellow", "pink", "brown", "gold", "beige"}
COOL = {"blue", "navy", "green", "purple", "grey", "silver"}
# Which seasons' clothes suit a day that feels like this.
FEEL_SEASONS = {
    "hot": ("summer",),
    "warm": ("spring", "summer"),
    "mild": ("spring", "autumn"),
    "cool": ("autumn", "winter"),
    "cold": ("winter",),
}
MAX_TRIES = 400  # random combinations scored per request, so a big closet stays fast on a Pi


def season_of(day: date) -> str:
    """Northern hemisphere, which is where the Pis live."""
    return ("winter", "spring", "summer", "autumn")[(day.month % 12) // 3]


def pair_score(a: list[str], b: list[str]) -> int:
    """How well two items' colours go together, from -2 (clash) to 2 (always fine)."""
    if not a or not b:
        return 1
    if set(a) <= NEUTRAL or set(b) <= NEUTRAL or set(a) & set(b):
        return 2
    if "multicolor" in a or "multicolor" in b:
        return -2
    if (set(a) <= WARM and set(b) <= WARM) or (set(a) <= COOL and set(b) <= COOL):
        return 1
    return -1


@dataclass
class Request:
    tag: str | None = None  # an occasion: only items with this tag, or with no tags at all
    seasons: tuple[str, ...] = ()  # only items for one of these seasons, or with no seasons at all
    locked: Item | None = None  # "what goes with this?": this item is in every outfit
    count: int = 3
    weather: Weather | None = None  # today's weather picks the seasons and whether a coat is needed

    def __post_init__(self):
        if self.weather:
            self.seasons = FEEL_SEASONS[self.weather.feel]

    @property
    def wants_coat(self) -> bool:
        if self.weather:
            return self.weather.feel in ("cool", "cold") or self.weather.rain >= 50
        return not set(self.seasons) <= {"spring", "summer"}


@dataclass
class Suggestion:
    items: list[Item]
    score: float
    reasons: list[str] = field(default_factory=list)

    @property
    def reason(self) -> str:
        return ". ".join(self.reasons)


def fits(item: Item, request: Request) -> bool:
    return (not request.tag or not item.tags or request.tag in item.tags) and (
        not request.seasons or not item.seasons or bool(set(request.seasons) & set(item.seasons))
    )


def suggest(
    items: list[Item], slot_of: dict[int, str], request: Request, rng: random.Random
) -> list[Suggestion]:
    """slot_of maps an item id to its slot. Returns up to request.count different outfits, best first."""
    by_slot: dict[str, list[Item]] = {}
    for item in items:
        if item.id in slot_of and (fits(item, request) or item is request.locked):
            by_slot.setdefault(slot_of[item.id], []).append(item)
    locked_slot = slot_of.get(request.locked.id) if request.locked else None
    if locked_slot:
        by_slot[locked_slot] = [request.locked]

    combos: list[tuple[Item, ...]] = []
    for core in CORES:
        if locked_slot and locked_slot in CORES[0] + CORES[1] and locked_slot not in core:
            continue  # a dress can't go with a locked top, and the other way round
        if all(by_slot.get(slot) for slot in core):
            combos += itertools.product(*(by_slot[slot] for slot in core))
    rng.shuffle(combos)

    best: dict[frozenset[int], Suggestion] = {}
    for core_items in combos[:MAX_TRIES]:
        outfit = list(core_items)
        for slot in EXTRAS:
            if slot == "coat" and not request.wants_coat and locked_slot != "coat":
                continue
            options = by_slot.get(slot, [])
            if options:  # the extra that goes best with what's already picked, a little randomly
                outfit.append(
                    max(
                        options,
                        key=lambda x: sum(pair_score(x.colors, o.colors) for o in outfit) + rng.random(),
                    )
                )
        if locked_slot and request.locked not in outfit:
            continue
        pairs = [pair_score(a.colors, b.colors) for a, b in itertools.combinations(outfit, 2)]
        if min(pairs, default=2) < 0 and rng.random() < 0.8:
            continue  # mostly skip clashing colours, but now and then a bold idea is fun
        score = sum(pairs) / max(len(pairs), 1) + rng.random() * 0.8
        key = frozenset(i.id for i in outfit)
        if key not in best or best[key].score < score:
            best[key] = Suggestion(outfit, score, reasons_for(outfit, request))
    return sorted(best.values(), key=lambda s: s.score, reverse=True)[: request.count]


def reasons_for(outfit: list[Item], request: Request) -> list[str]:
    colors = {c for item in outfit for c in item.colors}
    reasons = []
    if w := request.weather:
        rain = f", {w.rain}% chance of rain" if w.rain >= 30 else ""
        reasons.append(f"For {round(w.high)}° and {w.sky} in {w.city}{rain}")
    if request.locked:
        reasons.append(f"Built around your {request.locked.name}")
    if colors and colors <= NEUTRAL:
        reasons.append("All neutrals, easy to wear")
    elif colors - NEUTRAL and len(colors - NEUTRAL) == 1:
        reasons.append(f"One pop of {next(iter(colors - NEUTRAL))} on a calm base")
    elif colors - NEUTRAL <= WARM:
        reasons.append("Warm colours that go together")
    elif colors - NEUTRAL <= COOL:
        reasons.append("Cool colours that go together")
    else:
        reasons.append("A bold colour mix")
    if request.tag:
        reasons.append(f"Good for {request.tag}")
    return reasons
