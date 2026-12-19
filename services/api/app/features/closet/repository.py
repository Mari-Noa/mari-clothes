from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.features.closet.models import Item, Section


class ClosetRepository:
    """The only place that knows how sections and items are stored. Every query is scoped to one user."""

    def __init__(self, db: Session):
        self.db = db

    def sections(self, user_id: int) -> list[tuple[Section, int]]:
        counts = (
            select(Item.section_id, func.count().label("n"))
            .where(Item.user_id == user_id)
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

    def items(self, user_id: int, section_id: int | None, search: str | None) -> list[Item]:
        query = select(Item).where(Item.user_id == user_id).order_by(Item.created_at.desc(), Item.id.desc())
        if section_id:
            query = query.where(Item.section_id == section_id)
        if search:
            query = query.where(Item.name.ilike(f"%{search}%"))
        return list(self.db.scalars(query))

    def item(self, user_id: int, item_id: int) -> Item | None:
        item = self.db.get(Item, item_id)
        return item if item and item.user_id == user_id else None

    def add(self, obj: Item | Section) -> None:
        self.db.add(obj)
        self.db.flush()

    def delete(self, obj: Item | Section) -> None:
        self.db.delete(obj)

    def commit(self) -> None:
        self.db.commit()
