import random
from datetime import date

from app.features.closet.models import Item
from app.features.closet.service import to_out
from app.features.outfits import suggest
from app.features.outfits.models import Outfit
from app.features.outfits.repository import OutfitRepository
from app.features.outfits.schemas import OutfitIn, OutfitOut, OutfitPatch, SuggestionOut
from app.features.users.service import AuthError
from app.infra.metrics import SUGGESTIONS


class OutfitService:
    """Outfit rules. The random source and today's date are handed in, so tests get the same answer every run."""

    def __init__(self, repo: OutfitRepository, rng: random.Random | None = None, today: date | None = None):
        self.repo, self.rng, self.today = repo, rng or random.Random(), today or date.today()

    def suggestions(
        self, user_id: int, tag: str | None, item_id: int | None, count: int
    ) -> list[SuggestionOut]:
        items = self.repo.items(user_id)
        names = self.repo.section_names(user_id)
        slot_of = {
            i.id: suggest.SLOTS[names[i.section_id]]
            for i in items
            if names.get(i.section_id) in suggest.SLOTS
        }
        locked = next((i for i in items if i.id == item_id), None) if item_id else None
        if item_id and not locked:
            raise AuthError(404, "Item not found")
        if locked and locked.id not in slot_of:
            raise AuthError(
                422, "Outfits are built from tops, bottoms, dresses, shoes, coats, bags and jewelry"
            )
        request = suggest.Request(tag=tag, season=suggest.season_of(self.today), locked=locked, count=count)
        SUGGESTIONS.labels(kind="item" if locked else "occasion" if tag else "general").inc()
        return [
            SuggestionOut(items=[to_out(i) for i in s.items], reason=s.reason)
            for s in suggest.suggest(items, slot_of, request, self.rng)
        ]

    def _out(self, outfit: Outfit, items: dict[int, Item]) -> OutfitOut:
        return OutfitOut(
            id=outfit.id,
            name=outfit.name,
            favorite=outfit.favorite,
            items=[to_out(items[i]) for i in outfit.item_ids if i in items],
        )

    def outfits(self, user_id: int) -> list[OutfitOut]:
        items = {i.id: i for i in self.repo.items(user_id)}
        return [self._out(o, items) for o in self.repo.outfits(user_id)]

    def add(self, user_id: int, data: OutfitIn) -> OutfitOut:
        items = {i.id: i for i in self.repo.items(user_id)}
        if any(i not in items for i in data.item_ids):
            raise AuthError(404, "Item not found")
        outfit = Outfit(user_id=user_id, name=data.name.strip(), item_ids=list(dict.fromkeys(data.item_ids)))
        self.repo.add(outfit)
        self.repo.commit()
        return self._out(outfit, items)

    def update(self, user_id: int, outfit_id: int, data: OutfitPatch) -> OutfitOut:
        outfit = self.repo.outfit(user_id, outfit_id)
        if not outfit:
            raise AuthError(404, "Outfit not found")
        if data.name is not None:
            outfit.name = data.name.strip()
        if data.favorite is not None:
            outfit.favorite = data.favorite
        self.repo.commit()
        return self._out(outfit, {i.id: i for i in self.repo.items(user_id)})

    def delete(self, user_id: int, outfit_id: int) -> None:
        outfit = self.repo.outfit(user_id, outfit_id)
        if not outfit:
            raise AuthError(404, "Outfit not found")
        self.repo.delete(outfit)
        self.repo.commit()
