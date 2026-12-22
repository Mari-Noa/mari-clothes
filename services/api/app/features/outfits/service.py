import itertools
import random
from collections.abc import Callable
from datetime import date, timedelta

from app.features.closet.models import Item
from app.features.closet.schemas import ItemOut
from app.features.closet.service import to_out
from app.features.outfits import suggest
from app.features.outfits.models import Outfit, OutfitDislike
from app.features.outfits.repository import OutfitRepository
from app.features.outfits.schemas import (
    OutfitIn,
    OutfitOut,
    OutfitPatch,
    PackingOut,
    SuggestionOut,
    TodayOut,
    TripDayOut,
    WeatherOut,
)
from app.features.users.models import User
from app.features.users.service import AuthError
from app.infra import weather
from app.infra.metrics import SUGGESTIONS

MAX_TRIP_DAYS = 14
WORN_TOGETHER = 1  # pieces worn on the same day: a stronger like than saving them (0.5)
# shortcut: Friday and Saturday are the weekend, as in Israel; read it from the user's country if that changes.
WEEKEND = (4, 5)


def slotted(item: Item, slot_of: dict[int, str]) -> ItemOut:
    """The item as the app sees it, plus where it goes in the outfit picture."""
    return to_out(item).model_copy(update={"slot": slot_of.get(item.id)})


class OutfitService:
    """Outfit rules. The random source, today's date and the weather are handed in, so tests are repeatable."""

    def __init__(
        self,
        repo: OutfitRepository,
        rng: random.Random | None = None,
        today: date | None = None,
        forecast: Callable[[str], weather.Weather | None] = weather.today,
        trip_forecast: Callable[[str, date, date], dict[date, weather.Weather] | None] = weather.trip,
    ):
        self.repo, self.rng, self.today = repo, rng or random.Random(), today or date.today()
        self.forecast, self.trip_forecast = forecast, trip_forecast

    def _closet(self, user_id: int) -> tuple[list[Item], dict[int, str]]:
        """The user's items, and the outfit slot of each one that can be in an outfit."""
        items = self.repo.items(user_id)
        names = self.repo.section_names(user_id)
        return items, {
            i.id: suggest.SLOTS[names[i.section_id]]
            for i in items
            if names.get(i.section_id) in suggest.SLOTS
        }

    def _taste(self, user_id: int) -> dict:
        """What the owner liked and didn't: pairs from saved outfits (a favourite counts double) and pieces
        worn on the same day are a boost, pairs from 👎 ideas a penalty, and a 👎 outfit never comes back as
        it was. And per piece: worn this week is a minus, so the whole closet gets worn."""
        liked: dict[frozenset[int], float] = {}
        for outfit in self.repo.outfits(user_id):
            for a, b in itertools.combinations(set(outfit.item_ids), 2):
                key = frozenset((a, b))
                liked[key] = min(liked.get(key, 0) + (1 if outfit.favorite else 0.5), 2)
        days: dict[date, set[int]] = {}
        last: dict[int, date] = {}
        for item_id, day in self.repo.wears(user_id):
            days.setdefault(day, set()).add(item_id)
            last[item_id] = max(last.get(item_id, day), day)
        for worn in days.values():
            for a, b in itertools.combinations(sorted(worn), 2):
                key = frozenset((a, b))
                liked[key] = min(liked.get(key, 0) + WORN_TOGETHER, 2)
        fresh, forgotten = {}, set()
        for item_id, day in last.items():
            ago = (self.today - day).days
            if ago <= 2:
                fresh[item_id] = -1.5  # worn in the last couple of days
            elif ago <= 6:
                fresh[item_id] = -0.5
            elif ago >= 30:
                fresh[item_id], forgotten = 0.4, forgotten | {item_id}
        banned = set()
        for no in self.repo.dislikes(user_id):
            banned.add(frozenset(no.item_ids))
            for a, b in itertools.combinations(set(no.item_ids), 2):
                key = frozenset((a, b))
                liked[key] = max(liked.get(key, 0) - 0.5, -2)
        return {"liked": liked, "banned": banned, "fresh": fresh, "forgotten": forgotten}

    def dislike(self, user_id: int, item_ids: list[int]) -> None:
        owned = {i.id for i in self.repo.items(user_id)}
        if any(i not in owned for i in item_ids):
            raise AuthError(404, "Item not found")
        self.repo.add(OutfitDislike(user_id=user_id, item_ids=sorted(set(item_ids))))
        self.repo.commit()

    def _ideas(
        self, items: list[Item], slot_of: dict[int, str], request: suggest.Request
    ) -> list[SuggestionOut]:
        return [
            SuggestionOut(items=[slotted(i, slot_of) for i in s.items], reason=s.reason)
            for s in suggest.suggest(items, slot_of, request, self.rng)
        ]

    def today_ideas(self, user: User, count: int) -> TodayOut:
        """Outfits for today's weather in the user's city, or for the season when there's no forecast."""
        forecast = self.forecast(user.city) if user.city else None
        weekend = self.today.weekday() in WEEKEND
        request = suggest.Request(
            seasons=(suggest.season_of(self.today),),
            weather=forecast,
            count=count,
            day=("weekend" if weekend else "weekday") if user.weekday_style is not False else None,
            **self._taste(user.id),
        )
        SUGGESTIONS.labels(kind="weather").inc()
        return TodayOut(
            weather=WeatherOut(**vars(forecast), feel=forecast.feel) if forecast else None,
            ideas=self._ideas(*self._closet(user.id), request),
        )

    def packing(self, user_id: int, city: str, start: date, end: date) -> PackingOut:
        """An outfit for each day of a trip, for that day's forecast, and everything to pack, each piece once.

        Each day picks, out of a few good ideas, the one that reuses the most of what's already packed,
        so the suitcase stays small.
        """
        if end < start or (end - start).days >= MAX_TRIP_DAYS:
            raise AuthError(422, f"A trip is 1 to {MAX_TRIP_DAYS} days, ending on or after it starts")
        items, slot_of = self._closet(user_id)
        forecast = self.trip_forecast(city, start, end) or {}
        SUGGESTIONS.labels(kind="trip").inc()
        days, packed, taste = [], {}, self._taste(user_id)
        for n in range((end - start).days + 1):
            day = start + timedelta(days=n)
            w = forecast.get(day)
            request = suggest.Request(seasons=(suggest.season_of(day),), weather=w, count=3, **taste)
            ideas = suggest.suggest(items, slot_of, request, self.rng)
            outfit = max(ideas, key=lambda s: sum(i.id in packed for i in s.items), default=None)
            outfit_items = outfit.items if outfit else []
            packed |= {i.id: i for i in outfit_items}
            weather_out = WeatherOut(**vars(w), feel=w.feel) if w else None
            days.append(
                TripDayOut(day=day, weather=weather_out, items=[slotted(i, slot_of) for i in outfit_items])
            )
        order = ["coat", "top", "dress", "bottom", "shoes", "bag", "jewelry"]
        pack = sorted(packed.values(), key=lambda i: order.index(slot_of[i.id]))
        place = next((w.city for w in forecast.values()), city.strip().title())
        return PackingOut(city=place, days=days, pack=[slotted(i, slot_of) for i in pack])

    def suggestions(
        self, user_id: int, tag: str | None, item_id: int | None, count: int
    ) -> list[SuggestionOut]:
        items, slot_of = self._closet(user_id)
        locked = next((i for i in items if i.id == item_id), None) if item_id else None
        if item_id and not locked:
            raise AuthError(404, "Item not found")
        if locked and locked.id not in slot_of:
            raise AuthError(
                422, "Outfits are built from tops, bottoms, dresses, shoes, coats, bags and jewelry"
            )
        request = suggest.Request(
            tag=tag,
            seasons=(suggest.season_of(self.today),),
            locked=locked,
            count=count,
            **self._taste(user_id),
        )
        SUGGESTIONS.labels(kind="item" if locked else "occasion" if tag else "general").inc()
        return self._ideas(items, slot_of, request)

    def _out(self, outfit: Outfit, items: dict[int, Item], slot_of: dict[int, str]) -> OutfitOut:
        return OutfitOut(
            id=outfit.id,
            name=outfit.name,
            favorite=outfit.favorite,
            items=[slotted(items[i], slot_of) for i in outfit.item_ids if i in items],
            layout=outfit.layout,
        )

    def outfits(self, user_id: int) -> list[OutfitOut]:
        items, slot_of = self._closet(user_id)
        by_id = {i.id: i for i in items}
        return [self._out(o, by_id, slot_of) for o in self.repo.outfits(user_id)]

    def add(self, user_id: int, data: OutfitIn) -> OutfitOut:
        closet, slot_of = self._closet(user_id)
        items = {i.id: i for i in closet}
        if any(i not in items for i in data.item_ids):
            raise AuthError(404, "Item not found")
        if data.layout and not set(data.layout) <= set(data.item_ids):
            raise AuthError(422, "The layout places an item that isn't in the outfit")
        layout = {str(i): list(spot) for i, spot in data.layout.items()} if data.layout else None
        outfit = Outfit(
            user_id=user_id,
            name=data.name.strip(),
            item_ids=list(dict.fromkeys(data.item_ids)),
            layout=layout,
        )
        self.repo.add(outfit)
        self.repo.commit()
        return self._out(outfit, items, slot_of)

    def update(self, user_id: int, outfit_id: int, data: OutfitPatch) -> OutfitOut:
        outfit = self.repo.outfit(user_id, outfit_id)
        if not outfit:
            raise AuthError(404, "Outfit not found")
        if data.name is not None:
            outfit.name = data.name.strip()
        if data.favorite is not None:
            outfit.favorite = data.favorite
        self.repo.commit()
        closet, slot_of = self._closet(user_id)
        return self._out(outfit, {i.id: i for i in closet}, slot_of)

    def delete(self, user_id: int, outfit_id: int) -> None:
        outfit = self.repo.outfit(user_id, outfit_id)
        if not outfit:
            raise AuthError(404, "Outfit not found")
        self.repo.delete(outfit)
        self.repo.commit()
