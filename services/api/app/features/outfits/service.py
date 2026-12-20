import random
from collections.abc import Callable
from datetime import date

from app.features.closet.models import Item
from app.features.closet.schemas import ItemOut
from app.features.closet.service import to_out
from app.features.outfits import suggest
from app.features.outfits.models import Outfit
from app.features.outfits.repository import OutfitRepository
from app.features.outfits.schemas import OutfitIn, OutfitOut, OutfitPatch, SuggestionOut, TodayOut, WeatherOut
from app.features.users.models import User
from app.features.users.service import AuthError
from app.infra import weather
from app.infra.metrics import SUGGESTIONS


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
    ):
        self.repo, self.rng, self.today = repo, rng or random.Random(), today or date.today()
        self.forecast = forecast

    def _closet(self, user_id: int) -> tuple[list[Item], dict[int, str]]:
        """The user's items, and the outfit slot of each one that can be in an outfit."""
        items = self.repo.items(user_id)
        names = self.repo.section_names(user_id)
        return items, {
            i.id: suggest.SLOTS[names[i.section_id]]
            for i in items
            if names.get(i.section_id) in suggest.SLOTS
        }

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
        request = suggest.Request(seasons=(suggest.season_of(self.today),), weather=forecast, count=count)
        SUGGESTIONS.labels(kind="weather").inc()
        return TodayOut(
            weather=WeatherOut(**vars(forecast), feel=forecast.feel) if forecast else None,
            ideas=self._ideas(*self._closet(user.id), request),
        )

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
            tag=tag, seasons=(suggest.season_of(self.today),), locked=locked, count=count
        )
        SUGGESTIONS.labels(kind="item" if locked else "occasion" if tag else "general").inc()
        return self._ideas(items, slot_of, request)

    def _out(self, outfit: Outfit, items: dict[int, Item], slot_of: dict[int, str]) -> OutfitOut:
        return OutfitOut(
            id=outfit.id,
            name=outfit.name,
            favorite=outfit.favorite,
            items=[slotted(items[i], slot_of) for i in outfit.item_ids if i in items],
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
        outfit = Outfit(user_id=user_id, name=data.name.strip(), item_ids=list(dict.fromkeys(data.item_ids)))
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
