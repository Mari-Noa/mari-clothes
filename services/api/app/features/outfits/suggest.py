"""The outfit engine. Rules, not AI: pick a template, fill its slots, score the colours, keep the best.

Every kind of suggestion (general, per item, per occasion, per weather) is the same engine with
different filters going in, so a new kind means a new Request field, not a new engine.
"""

import itertools
import random
from dataclasses import dataclass, field
from datetime import date

from app.features.closet.models import Item
from app.features.closet.service import display_name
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
DRESSY = {"work", "party", "date", "formal"}  # none of these goes with gym clothes
CLASH = -5  # a pair this bad (warm + cool brights, gym + dressy) only shows up when nothing else can
# Which seasons' clothes suit a day that feels like this.
FEEL_SEASONS = {
    "hot": ("summer",),
    "warm": ("spring", "summer"),
    "mild": ("spring", "autumn"),
    "cool": ("autumn", "winter"),
    "cold": ("winter",),
}
# Which warmth of top, bottom or dress suits a day that feels like this (items with no warmth always fit).
FEEL_WARMTH = {
    "hot": ("light",),
    "warm": ("light", "medium"),
    "mild": ("light", "medium"),
    "cool": ("medium", "warm"),
    "cold": ("medium", "warm"),
}
SWING = 10  # a day whose low is this many degrees under its high calls for a layer to take off
METALS = {"gold", "silver"}
MAX_CORES = 4000  # top + bottom pairs given a quick score; a bigger closet gets a random sample of this many
BUILD = 40  # the best of those get shoes, coat, bag and jewelry added and a full score
RAINY = 50  # % chance of rain from which "not for rain" pieces stay home
CORE_SLOTS = ("top", "bottom", "dress")
WORK = {"work", "formal"}


def season_of(day: date) -> str:
    """Northern hemisphere, which is where the Pis live."""
    return ("winter", "spring", "summer", "autumn")[(day.month % 12) // 3]


def pair_score(a: list[str], b: list[str]) -> float:
    """How well two items' colours go together, from -5 (clash) to 2 (the same colour, or both neutral)."""
    if not a or not b:
        return 1
    if set(a) & set(b) or (set(a) | set(b)) <= NEUTRAL - {"gold", "silver"}:
        return 2  # tonal looks, like a brown jacket with a brown bag, rank highest
    if {"gold", "silver"} <= set(a) | set(b) and (set(a) | set(b)) <= NEUTRAL:
        return -1  # mixed metals
    if set(a) <= NEUTRAL or set(b) <= NEUTRAL:
        return 1.5
    if "multicolor" in a or "multicolor" in b:
        return CLASH
    if (set(a) <= WARM and set(b) <= WARM) or (set(a) <= COOL and set(b) <= COOL):
        return 1
    return CLASH


def metal_score(a: list[str], b: list[str]) -> float:
    """Gold details with gold, silver with silver. Mixing them looks accidental."""
    ma, mb = set(a) & METALS, set(b) & METALS
    if not ma or not mb:
        return 0
    return 0.5 if ma & mb else -1


def style_score(a: list[str], b: list[str]) -> float:
    """Do two items belong to the same kind of day? Untagged items go with anything."""
    if not a or not b:
        return 0
    if set(a) & set(b):
        return 1
    if ("sport" in a and DRESSY & set(b)) or ("sport" in b and DRESSY & set(a)):
        return CLASH
    return -1


@dataclass
class Request:
    tag: str | None = None  # an occasion: only items with this tag, or with no tags at all
    seasons: tuple[str, ...] = ()  # only items for one of these seasons, or with no seasons at all
    locked: Item | None = None  # "what goes with this?": this item is in every outfit
    count: int = 3
    weather: Weather | None = None  # today's weather picks the seasons and whether a coat is needed
    # Pairs from saved outfits (a boost) and from 👎 ideas (a penalty), and the 👎 outfits themselves.
    liked: dict[frozenset[int], float] = field(default_factory=dict)
    banned: set[frozenset[int]] = field(default_factory=set)
    # Per item, from what was worn when: worn this week is a minus, not worn for a month a plus.
    fresh: dict[int, float] = field(default_factory=dict)
    forgotten: set[int] = field(default_factory=set)  # worn before, but not for a month or more
    day: str | None = None  # "weekday" leans towards work pieces, "weekend" away from them

    def __post_init__(self):
        if self.weather:
            self.seasons = FEEL_SEASONS[self.weather.feel]

    @property
    def wants_coat(self) -> bool:
        if self.weather:
            return self.weather.feel in ("cool", "cold") or self.weather.rain >= 50 or self.swingy
        return not set(self.seasons) <= {"spring", "summer"}

    @property
    def swingy(self) -> bool:
        return bool(self.weather) and self.weather.high - self.weather.low >= SWING

    @property
    def rainy(self) -> bool:
        return bool(self.weather) and self.weather.rain >= RAINY

    def bonus(self, item: Item) -> float:
        """How much this piece is wanted today, apart from how it matches."""
        if item is self.locked:
            return 0
        b = self.fresh.get(item.id, 0)
        tags = set(item.tags or [])
        if self.day == "weekday" and tags & WORK:
            b += 0.4
        elif self.day == "weekend" and tags and tags <= WORK:
            b -= 0.4
        return b

    def warm_enough(self, item: Item, slot: str) -> bool:
        if not self.weather or not item.warmth or slot not in ("top", "bottom", "dress"):
            return True
        return item.warmth in FEEL_WARMTH[self.weather.feel]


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
        ok = item.id in slot_of and fits(item, request) and request.warm_enough(item, slot_of[item.id])
        if ok or item is request.locked:
            by_slot.setdefault(slot_of[item.id], []).append(item)
    kept_dry = False
    if (
        request.rainy
    ):  # pieces that mind the rain stay home, unless a top, bottom or dress has no other choice
        for slot, options in by_slot.items():
            dry = [i for i in options if i.rain_ok is not False or i is request.locked]
            if len(dry) < len(options) and (dry or slot not in CORE_SLOTS):
                by_slot[slot], kept_dry = dry, True
    locked_slot = slot_of.get(request.locked.id) if request.locked else None
    if locked_slot:
        by_slot[locked_slot] = [request.locked]

    combos: list[tuple[Item, ...]] = []
    for core in CORES:
        if locked_slot and locked_slot in CORES[0] + CORES[1] and locked_slot not in core:
            continue  # a dress can't go with a locked top, and the other way round
        if all(by_slot.get(slot) for slot in core):
            combos += itertools.product(*(by_slot[slot] for slot in core))
    if len(combos) > MAX_CORES:
        combos = rng.sample(combos, MAX_CORES)

    def plain(item: Item) -> list[str]:  # a pattern is multicoloured by nature; judge its other colours
        return [c for c in item.colors if c != "multicolor"] if item.pattern else item.colors

    def pair(a: Item, b: Item) -> float:
        colour, style = pair_score(plain(a), plain(b)), style_score(a.tags, b.tags)
        if CLASH in (colour, style) or (a.pattern and b.pattern):  # one pattern per outfit
            return CLASH
        taste = request.liked.get(frozenset((a.id, b.id)), 0)
        return colour + style + metal_score(a.colors, b.colors) + taste

    def quick(core: tuple[Item, ...]) -> float:  # top + bottom (or a dress) alone, before the extras
        pairs = [pair(a, b) for a, b in itertools.combinations(core, 2)]
        return (
            (sum(pairs) / len(pairs) if pairs else 1.5) + sum(map(request.bonus, core)) + rng.random() * 0.3
        )

    best: dict[frozenset[int], Suggestion] = {}
    for core_items in sorted(combos, key=quick, reverse=True)[:BUILD]:
        outfit = list(core_items)
        for slot in EXTRAS:
            if slot == "coat" and not request.wants_coat and locked_slot != "coat":
                continue
            # Only extras that clash with nothing picked: no shoes beats gym shoes with suit trousers.
            options = [x for x in by_slot.get(slot, []) if all(pair(x, o) > CLASH for o in outfit)]
            if options:  # the extra that goes best with what's already picked
                outfit.append(
                    max(options, key=lambda x: sum(pair(x, o) for o in outfit) + rng.random() * 0.3)
                )
        if locked_slot and request.locked not in outfit:
            continue
        score = outfit_score(outfit, [pair(a, b) for a, b in itertools.combinations(outfit, 2)])
        if score > CLASH:
            score += sum(map(request.bonus, outfit))
        score += rng.random() * 0.3  # a little variety for Shuffle, never enough to beat a better match
        key = frozenset(i.id for i in outfit)
        if key in request.banned:
            continue
        if key not in best or best[key].score < score:
            pairs = [frozenset((a.id, b.id)) for a, b in itertools.combinations(outfit, 2)]
            liked = any(request.liked.get(p, 0) > 0 for p in pairs)
            layered = request.swingy and any(slot_of[i.id] == "coat" for i in outfit)
            best[key] = Suggestion(outfit, score, reasons_for(outfit, request, liked, layered, kept_dry))
    ranked = sorted(best.values(), key=lambda s: s.score, reverse=True)
    good = [s for s in ranked if s.score > CLASH + 1]
    # a clashing idea only when the closet can't make a good one
    return varied(good or ranked, slot_of, request)


def varied(ranked: list[Suggestion], slot_of: dict[int, str], request: Request) -> list[Suggestion]:
    """The best ideas that don't share a top, bottom or dress, so Shuffle gives real choices.
    Ideas that repeat a piece only fill in when the closet is too small for that."""
    picked: list[Suggestion] = []
    used: set[int] = set()
    for s in ranked:
        core = {i.id for i in s.items if slot_of.get(i.id) in CORE_SLOTS and i is not request.locked}
        if not core & used:
            picked.append(s)
            used |= core
    picked += [s for s in ranked if s not in picked]
    return picked[: request.count]


def outfit_score(outfit: list[Item], pairs: list[float]) -> float:
    """The average pair, plus the whole-outfit colour rules stylists use. A clash sinks it to the bottom."""
    brights = {c for item in outfit for c in item.colors} - NEUTRAL
    if (
        min(pairs, default=2) <= CLASH
        or len(brights) > 2
        or (len(brights) == 2 and not (brights <= WARM or brights <= COOL))
    ):
        return CLASH  # still listed when it's all the closet can make, but after every good idea
    return sum(pairs) / max(len(pairs), 1) + (0.5 if len(brights) == 1 else 0)  # one accent colour looks best


def reasons_for(
    outfit: list[Item], request: Request, liked: bool = False, layered: bool = False, kept_dry: bool = False
) -> list[str]:
    colors = {c for item in outfit for c in item.colors}
    reasons = []
    if w := request.weather:
        rain = f", {w.rain}% chance of rain" if w.rain >= 30 else ""
        reasons.append(f"For {round(w.high)}° and {w.sky} in {w.city}{rain}")
        if layered:
            reasons.append(f"A layer for the {round(w.low)}° morning, off by noon")
        if kept_dry:
            reasons.append("Nothing that minds the rain")
    if request.locked:
        reasons.append(f"Built around your {display_name(request.locked).lower()}")
    # Three or more pieces in one colour, like the brown leather looks; a bright colour wins over a neutral.
    tonal = sorted((c for c in colors if sum(c in i.colors for i in outfit) >= 3), key=lambda c: c in NEUTRAL)
    if tonal:
        reasons.append(f"A tonal {tonal[0]} look")
    elif colors and colors <= NEUTRAL:
        reasons.append("All neutrals, easy to wear")
    elif colors - NEUTRAL and len(colors - NEUTRAL) == 1:
        reasons.append(f"One pop of {next(iter(colors - NEUTRAL))} on a calm base")
    elif colors - NEUTRAL <= WARM:
        reasons.append("Warm colours that go together")
    elif colors - NEUTRAL <= COOL:
        reasons.append("Cool colours that go together")
    else:
        reasons.append("A bold colour mix")
    tags = [set(i.tags) for i in outfit if i.tags]
    if request.tag:
        reasons.append(f"Good for {request.tag}")
    elif len(tags) >= 2 and (shared := set.intersection(*tags)):
        reasons.append(f"All {min(shared)} pieces")
    if patterned := next((i.pattern for i in outfit if i.pattern), None):
        reasons.append(f"One {patterned} piece, the rest plain")
    metal = {c for i in outfit for c in i.colors} & METALS
    if len(metal) == 1 and sum(bool(set(i.colors) & METALS) for i in outfit) >= 2:
        reasons.append(f"Matching {next(iter(metal))} details")
    if liked:
        reasons.append("Like outfits you saved and wore")
    if back := next((i for i in outfit if i.id in request.forgotten and i is not request.locked), None):
        reasons.append(f"Your {display_name(back).lower()} hasn't been out in a while")
    if request.day == "weekday" and any(set(i.tags or []) & WORK for i in outfit):
        reasons.append("Ready for a work day")
    return reasons
