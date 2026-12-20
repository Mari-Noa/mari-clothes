from datetime import date

from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.orm import Session

from app.features.closet.models import Item, Section, Wear


class ClosetRepository:
    """The only place that knows how sections and items are stored. Every query is scoped to one user."""

    def __init__(self, db: Session):
        self.db = db

    def sections(self, user_id: int) -> list[tuple[Section, int]]:
        counts = (
            select(Item.section_id, func.count().label("n"))
            .where(Item.user_id == user_id, Item.draft.is_(False))
            .group_by(Item.section_id)
            .subquery()
        )
        rows = self.db.execute(
            select(Section, func.coalesce(counts.c.n, 0))
            .outerjoin(counts, counts.c.section_id == Section.id)
            .where(or_(Section.user_id.is_(None), Section.user_id == user_id))
            .order_by(Section.position, Section.name)
        )
        return [(section, n) for section, n in rows]

    def section(self, user_id: int, section_id: int) -> Section | None:
        section = self.db.get(Section, section_id)
        return section if section and section.user_id in (None, user_id) else None

    def items(
        self, user_id: int, section_id: int | None, search: str | None, drafts: bool = False,
        words: dict[str, str | None] | None = None,
    ) -> list[Item]:  # fmt: skip
        """The closet, or (drafts=True) only the photos still waiting for their details.

        words filters the JSON lists, e.g. {"colors": "navy"}: the lists hold fixed words, so matching
        '"navy"' in their text works the same on SQLite and Postgres, inside the database.
        """
        query = select(Item).where(Item.user_id == user_id, Item.draft.is_(drafts))
        query = query.order_by(Item.created_at.desc(), Item.id.desc())
        if section_id:
            query = query.where(Item.section_id == section_id)
        if search:
            query = query.where(Item.name.ilike(f"%{search}%"))
        for column, word in (words or {}).items():
            if word:
                query = query.where(cast(getattr(Item, column), String).like(f'%"{word}"%'))
        return list(self.db.scalars(query))

    def item(self, user_id: int, item_id: int) -> Item | None:
        item = self.db.get(Item, item_id)
        return item if item and item.user_id == user_id else None

    def photo_count(self, user_id: int) -> int:
        query = select(func.count()).where(Item.user_id == user_id, Item.photo_status != "none")
        return self.db.scalar(query) or 0

    def wear_stats(self, user_id: int) -> dict[int, tuple[int, date]]:
        """item id → (times worn, last day worn), for every item this user has worn."""
        rows = self.db.execute(
            select(Wear.item_id, func.count(), func.max(Wear.worn_on))
            .where(Wear.user_id == user_id)
            .group_by(Wear.item_id)
        )
        return {item_id: (n, last) for item_id, n, last in rows}

    def wear(self, item_id: int, day: date) -> Wear | None:
        return self.db.scalar(select(Wear).where(Wear.item_id == item_id, Wear.worn_on == day))

    def add(self, obj: Item | Section | Wear) -> None:
        self.db.add(obj)
        self.db.flush()

    def delete(self, obj: Item | Section | Wear) -> None:
        self.db.delete(obj)

    def commit(self) -> None:
        self.db.commit()
