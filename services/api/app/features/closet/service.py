from collections.abc import Callable
from datetime import date

from app import settings
from app.features.closet import photos
from app.features.closet.models import Item, Section, Wear
from app.features.closet.repository import ClosetRepository
from app.features.closet.schemas import ItemIn, ItemOut, ItemPatch, SectionOut
from app.features.users.service import AuthError
from app.infra.storage import PhotoStorage

NEW_ITEM = "New item"  # the name older versions of "Many photos" gave each photo; treated as no name
# What an unnamed item is called, by its section: "Navy top", "Brown jacket".
NOUNS = {
    "Tops": "top",
    "Bottoms": "bottoms",
    "Dresses": "dress",
    "Shoes": "shoes",
    "Coats and jackets": "jacket",
    "Bags": "bag",
    "Jewelry": "jewelry",
    "Accessories": "accessory",
}


def display_name(item: Item) -> str:
    """The owner's name for it, or its colour and kind when they didn't give one."""
    if item.name and item.name.strip() and item.name != NEW_ITEM:
        return item.name
    section = item.section.name if item.section else "Item"
    noun = NOUNS.get(section, section.lower())
    return f"{item.colors[0]} {noun}".capitalize() if item.colors else noun.capitalize()


def to_out(item: Item, wears: tuple[int, date | None] = (0, None)) -> ItemOut:
    ready = item.photo_status == "ready"
    cutout = ready and item.cutout_status == "ready"
    return ItemOut(
        id=item.id,
        name=display_name(item),
        named=bool(item.name and item.name.strip() and item.name != NEW_ITEM),
        section_id=item.section_id,
        brand=item.brand,
        colors=item.colors,
        seasons=item.seasons,
        tags=item.tags,
        warmth=item.warmth,
        pattern=item.pattern,
        rain_ok=item.rain_ok is not False,
        photo_status=item.photo_status,
        thumb_url=photos.signed_url(item.id, "thumb") if ready else None,
        photo_url=photos.signed_url(item.id, "full") if ready else None,
        cutout_status=item.cutout_status,
        cutout_url=f"{photos.signed_url(item.id, 'cutout')}&v={item.cutout_version}" if cutout else None,
        mask_url=f"{photos.signed_url(item.id, 'mask')}&v={item.cutout_version}" if cutout else None,
        wear_count=wears[0],
        last_worn=wears[1],
        draft=item.draft,
    )


class ClosetService:
    """Closet rules. Gets its storage and job queue handed in, so tests can pass fakes."""

    def __init__(
        self,
        repo: ClosetRepository,
        storage: PhotoStorage,
        enqueue: Callable[[int], None],
        enqueue_cutout: Callable[..., None] = lambda *_: None,
    ):
        self.repo, self.storage, self.enqueue, self.enqueue_cutout = repo, storage, enqueue, enqueue_cutout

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
        color: str | None = None, season: str | None = None, tag: str | None = None, drafts: bool = False,
    ) -> list[ItemOut]:  # fmt: skip
        wears = self.repo.wear_stats(user_id)
        words = {"colors": color, "seasons": season, "tags": tag}
        return [
            to_out(i, wears.get(i.id, (0, None)))
            for i in self.repo.items(user_id, section_id, search, drafts, words)
        ]

    def item(self, user_id: int, item_id: int) -> Item:
        item = self.repo.item(user_id, item_id)
        if not item:
            raise AuthError(404, "Item not found")
        return item

    def item_out(self, user_id: int, item_id: int) -> ItemOut:
        return to_out(self.item(user_id, item_id), self.repo.wear_stats(user_id).get(item_id, (0, None)))

    def request_cutout(self, user_id: int, item_id: int) -> ItemOut:
        """Queue background removal, e.g. for photos added before it existed."""
        item = self.item(user_id, item_id)
        if item.photo_status != "ready":
            raise AuthError(409, "This item has no photo yet")
        if item.cutout_status != "processing":
            item.cutout_status = "processing"
            self.repo.commit()
            self.enqueue_cutout(item.id)
        return self.item_out(user_id, item_id)

    def edit_cutout(self, user_id: int, item_id: int, strokes: list[dict]) -> ItemOut:
        """Brush strokes painted by hand: the worker applies them to the cut-out's mask."""
        item = self.item(user_id, item_id)
        if item.photo_status != "ready":
            raise AuthError(409, "This item has no photo yet")
        if item.cutout_status == "processing":
            raise AuthError(409, "The cut-out is still being made, try again in a moment")
        item.cutout_status = "processing"
        self.repo.commit()
        self.enqueue_cutout(item.id, strokes)
        return self.item_out(user_id, item_id)

    def remove_cutout(self, user_id: int, item_id: int) -> ItemOut:
        """Go back to the original photo when the cut-out came out wrong."""
        item = self.item(user_id, item_id)
        self.storage.delete(photos.photo_key(user_id, item.id, "cutout"))
        self.storage.delete(photos.old_cutout_key(user_id, item.id))
        item.cutout_status = "none"
        item.cutout_bytes = 0  # shortcut: the outline stays (a few KB) for "by hand" later; not counted
        self.repo.commit()
        return self.item_out(user_id, item_id)

    def wear(self, user_id: int, item_id: int, day: date) -> ItemOut:
        item = self.item(user_id, item_id)
        if not self.repo.wear(item.id, day):  # wearing it twice in one day counts once
            self.repo.add(Wear(user_id=user_id, item_id=item.id, worn_on=day))
            self.repo.commit()
        return self.item_out(user_id, item_id)

    def unwear(self, user_id: int, item_id: int, day: date) -> ItemOut:
        item = self.item(user_id, item_id)
        if wear := self.repo.wear(item.id, day):
            self.repo.delete(wear)
            self.repo.commit()
        return self.item_out(user_id, item_id)

    def add_item(self, user_id: int, data: ItemIn, photo: bytes | None) -> ItemOut:
        self._check_section(user_id, data.section_id)
        if photo is not None and not photos.is_image(photo):
            raise AuthError(422, "That file is not a photo we can read")
        limit = settings.MAX_PHOTOS_PER_USER
        if photo is not None and self.repo.photo_count(user_id) >= limit:
            raise AuthError(409, f"Your closet is full: up to {limit} photos each. Delete some to add more")
        item = Item(
            user_id=user_id,
            **data.model_dump(exclude={"remove_background"}),
            photo_status="processing" if photo else "none",
            cutout_status="wanted" if photo and data.remove_background else "none",  # made after the photo
        )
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
        if (
            item.draft and changes.get("draft") is False
        ):  # checked before anything changes, so a refusal saves nothing
            after = {k: v for k, v in changes.items() if v is not None}
            colors = after.get("colors", item.colors)
            seasons, tags = after.get("seasons", item.seasons), after.get("tags", item.tags)
            missing = [
                word
                for word, empty in [
                    ("a colour", not colors),
                    ("a season", not seasons),
                    ("what it's good for", not tags),
                ]
                if empty
            ]
            if missing:
                raise AuthError(422, f"Before it joins your closet, give it {', '.join(missing)}")
        for field, value in changes.items():
            if value is not None or field in (
                "brand",
                "warmth",
                "pattern",
            ):  # the optional ones can be cleared
                setattr(item, field, value)
        self.repo.commit()
        return self.item_out(user_id, item_id)

    def delete_item(self, user_id: int, item_id: int) -> None:
        item = self.item(user_id, item_id)
        for size in [*photos.SIZES, "cutout"]:
            self.storage.delete(photos.photo_key(user_id, item.id, size))
        self.storage.delete(photos.old_cutout_key(user_id, item.id))
        self.storage.delete(photos.photo_key(user_id, item.id, "mask"))
        self.repo.delete(item)
        self.repo.commit()

    def _check_section(self, user_id: int, section_id: int) -> None:
        if not self.repo.section(user_id, section_id):
            raise AuthError(422, "Pick one of your sections")
