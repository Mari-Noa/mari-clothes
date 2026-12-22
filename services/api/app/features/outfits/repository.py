from datetime import date

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.features.closet.models import Item, Section, Wear
from app.features.outfits.models import Outfit, OutfitDislike


class OutfitRepository:
    """Where outfits are stored, and the closet data the engine needs. Every query is scoped to one user."""

    def __init__(self, db: Session):
        self.db = db

    def items(self, user_id: int) -> list[Item]:
        query = select(Item).where(Item.user_id == user_id, Item.draft.is_(False))
        return list(self.db.scalars(query.order_by(Item.id)))

    def section_names(self, user_id: int) -> dict[int, str]:
        rows = self.db.execute(
            select(Section.id, Section.name).where(or_(Section.user_id.is_(None), Section.user_id == user_id))
        )
        return {section_id: name for section_id, name in rows}

    def outfits(self, user_id: int) -> list[Outfit]:
        query = select(Outfit).where(Outfit.user_id == user_id)
        return list(self.db.scalars(query.order_by(Outfit.favorite.desc(), Outfit.id.desc())))

    def wears(self, user_id: int) -> list[tuple[int, date]]:
        """Every "I wore this" of the user: which item, which day."""
        rows = self.db.execute(select(Wear.item_id, Wear.worn_on).where(Wear.user_id == user_id))
        return [(item_id, day) for item_id, day in rows]

    def dislikes(self, user_id: int) -> list[OutfitDislike]:
        return list(self.db.scalars(select(OutfitDislike).where(OutfitDislike.user_id == user_id)))

    def outfit(self, user_id: int, outfit_id: int) -> Outfit | None:
        outfit = self.db.get(Outfit, outfit_id)
        return outfit if outfit and outfit.user_id == user_id else None

    def add(self, outfit: Outfit | OutfitDislike) -> None:
        self.db.add(outfit)
        self.db.flush()

    def delete(self, outfit: Outfit) -> None:
        self.db.delete(outfit)

    def commit(self) -> None:
        self.db.commit()
