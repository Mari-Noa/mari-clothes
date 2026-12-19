from collections.abc import Callable

from app.features.closet import photos
from app.features.closet.models import Item, Section
from app.features.closet.repository import ClosetRepository
from app.features.closet.schemas import ItemIn, ItemOut, ItemPatch, SectionOut
from app.features.users.service import AuthError
from app.infra.storage import PhotoStorage


def to_out(item: Item) -> ItemOut:
    ready = item.photo_status == "ready"
    return ItemOut(
        id=item.id,
        name=item.name,
        section_id=item.section_id,
        brand=item.brand,
        colors=item.colors,
        seasons=item.seasons,
        tags=item.tags,
        photo_status=item.photo_status,
        thumb_url=photos.signed_url(item.id, "thumb") if ready else None,
        photo_url=photos.signed_url(item.id, "full") if ready else None,
    )


class ClosetService:
    """Closet rules. Gets its storage and job queue handed in, so tests can pass fakes."""

    def __init__(self, repo: ClosetRepository, storage: PhotoStorage, enqueue: Callable[[int], None]):
        self.repo, self.storage, self.enqueue = repo, storage, enqueue

    def sections(self, user_id: int) -> list[SectionOut]:
        return [
            SectionOut(id=s.id, name=s.name, custom=s.user_id is not None, item_count=n)
            for s, n in self.repo.sections(user_id)
        ]

    def add_section(self, user_id: int, name: str) -> SectionOut:
        section = Section(user_id=user_id, name=name.strip())
        self.repo.add(section)
        self.repo.commit()
        return SectionOut(id=section.id, name=section.name, custom=True, item_count=0)

    def delete_section(self, user_id: int, section_id: int) -> None:
        section = self.repo.section(user_id, section_id)
        if not section or section.user_id is None:
            raise AuthError(404, "Section not found")
        if self.repo.items(user_id, section_id, None):
            raise AuthError(409, "Move or delete the items in this section first")
        self.repo.delete(section)
        self.repo.commit()

    def items(
        self, user_id: int, section_id: int | None = None, search: str | None = None,
        color: str | None = None, season: str | None = None, tag: str | None = None,
    ) -> list[ItemOut]:  # fmt: skip
        # shortcut: colour/season/tag filters run in Python; move them into SQL past a few thousand items.
        return [
            to_out(i)
            for i in self.repo.items(user_id, section_id, search)
            if (not color or color in i.colors)
            and (not season or season in i.seasons)
            and (not tag or tag in i.tags)
        ]

    def item(self, user_id: int, item_id: int) -> Item:
        item = self.repo.item(user_id, item_id)
        if not item:
            raise AuthError(404, "Item not found")
        return item

    def add_item(self, user_id: int, data: ItemIn, photo: bytes | None) -> ItemOut:
        self._check_section(user_id, data.section_id)
        if photo is not None and not photos.is_image(photo):
            raise AuthError(422, "That file is not a photo we can read")
        item = Item(user_id=user_id, **data.model_dump(), photo_status="processing" if photo else "none")
        self.repo.add(item)
        if photo:
            self.storage.save(photos.upload_key(user_id, item.id), photo)
        self.repo.commit()
        if photo:
            self.enqueue(item.id)
        return to_out(item)

    def update_item(self, user_id: int, item_id: int, data: ItemPatch) -> ItemOut:
        item = self.item(user_id, item_id)
        changes = data.model_dump(exclude_unset=True)
        if changes.get("section_id") is not None:
            self._check_section(user_id, changes["section_id"])
        for field, value in changes.items():
            if value is not None or field == "brand":  # brand is the only field that can be cleared
                setattr(item, field, value)
        self.repo.commit()
        return to_out(item)

    def delete_item(self, user_id: int, item_id: int) -> None:
        item = self.item(user_id, item_id)
        for size in photos.SIZES:
            self.storage.delete(photos.photo_key(user_id, item.id, size))
        self.repo.delete(item)
        self.repo.commit()

    def _check_section(self, user_id: int, section_id: int) -> None:
        if not self.repo.section(user_id, section_id):
            raise AuthError(422, "Pick one of your sections")
