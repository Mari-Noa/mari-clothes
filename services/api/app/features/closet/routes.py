from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app import settings
from app.features.closet import photos
from app.features.closet.models import Item
from app.features.closet.repository import ClosetRepository
from app.features.closet.schemas import (
    Color,
    CutoutEdit,
    ItemIn,
    ItemOut,
    ItemPatch,
    Options,
    PhotoSize,
    Season,
    SectionIn,
    SectionOut,
    Tag,
)  # fmt: skip
from app.features.closet.service import ClosetService
from app.features.closet.tasks import make_cutout, process_photo
from app.features.users.routes import CurrentUser
from app.infra.db import get_db
from app.infra.storage import get_storage

router = APIRouter()


def get_service(db: Annotated[Session, Depends(get_db)]) -> ClosetService:
    return ClosetService(ClosetRepository(db), get_storage(), process_photo.delay, make_cutout.delay)


Service = Annotated[ClosetService, Depends(get_service)]


@router.get("/options")
def options() -> Options:
    return Options()


@router.get("/sections")
def sections(user: CurrentUser, service: Service) -> list[SectionOut]:
    return service.sections(user.id)


@router.post("/sections", status_code=201)
def add_section(data: SectionIn, user: CurrentUser, service: Service) -> SectionOut:
    return service.add_section(user.id, data.name)


@router.delete("/sections/{section_id}", status_code=204)
def delete_section(section_id: int, user: CurrentUser, service: Service) -> Response:
    service.delete_section(user.id, section_id)
    return Response(status_code=204)


@router.get("/items")
def items(
    user: CurrentUser, service: Service, section_id: int | None = None, q: str | None = None,
    color: Color | None = None, season: Season | None = None, tag: Tag | None = None, drafts: bool = False,
) -> list[ItemOut]:  # fmt: skip
    """Your closet; drafts=true lists only the photos still waiting for their details instead."""
    return service.items(user.id, section_id, q, color, season, tag, drafts)


@router.post("/items", status_code=201)
async def add_item(
    user: CurrentUser,
    service: Service,
    data: Annotated[str, Form(description="The item's fields as JSON, see ItemIn")],
    photo: Annotated[UploadFile | None, File()] = None,
) -> ItemOut:
    try:
        item = ItemIn.model_validate_json(data)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False)) from e
    content = await photo.read(settings.MAX_UPLOAD_BYTES + 1) if photo else None
    if content is not None and len(content) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Photos can be up to 10 MB")
    return service.add_item(user.id, item, content)


@router.get("/items/{item_id}")
def item(item_id: int, user: CurrentUser, service: Service) -> ItemOut:
    return service.item_out(user.id, item_id)


@router.patch("/items/{item_id}")
def update_item(item_id: int, data: ItemPatch, user: CurrentUser, service: Service) -> ItemOut:
    return service.update_item(user.id, item_id, data)


@router.delete("/items/{item_id}", status_code=204)
def delete_item(item_id: int, user: CurrentUser, service: Service) -> Response:
    service.delete_item(user.id, item_id)
    return Response(status_code=204)


@router.post("/items/{item_id}/cutout", status_code=202)
def request_cutout(item_id: int, user: CurrentUser, service: Service) -> ItemOut:
    return service.request_cutout(user.id, item_id)


@router.post("/items/{item_id}/cutout/edits", status_code=202)
def edit_cutout(item_id: int, data: CutoutEdit, user: CurrentUser, service: Service) -> ItemOut:
    """Erase or bring back parts of the cut-out by hand."""
    return service.edit_cutout(user.id, item_id, [s.model_dump() for s in data.strokes])


@router.delete("/items/{item_id}/cutout")
def remove_cutout(item_id: int, user: CurrentUser, service: Service) -> ItemOut:
    return service.remove_cutout(user.id, item_id)


@router.post("/items/{item_id}/wears")
def wear(item_id: int, user: CurrentUser, service: Service, day: date | None = None) -> ItemOut:
    """Mark the item as worn, today unless a day is given."""
    return service.wear(user.id, item_id, day or date.today())


@router.delete("/items/{item_id}/wears/{day}")
def unwear(item_id: int, day: date, user: CurrentUser, service: Service) -> ItemOut:
    return service.unwear(user.id, item_id, day)


@router.get("/items/{item_id}/photo/{size}")
def photo(
    item_id: int, size: PhotoSize, expires: int, sig: str, db: Annotated[Session, Depends(get_db)]
) -> Response:
    """No login here: the signature in the link proves the owner's app asked for it."""
    item = db.get(Item, item_id)
    if not photos.check_signature(item_id, size, expires, sig) or not item or item.photo_status != "ready":
        raise HTTPException(404, "Photo not found")
    if size in ("cutout", "mask") and item.cutout_status != "ready":
        raise HTTPException(404, "Photo not found")
    storage, media = get_storage(), {"cutout": "image/webp", "mask": "image/png"}.get(size, "image/jpeg")
    try:
        data = storage.load(photos.photo_key(item.user_id, item.id, size))
    except Exception:
        if size == "mask":
            raise HTTPException(404, "No mask for this cut-out yet") from None  # cut-outs from before masks
        if size != "cutout":
            raise
        # shortcut: an old PNG cut-out not converted yet; remove this fallback once shrink has run on the Pis.
        data, media = storage.load(photos.old_cutout_key(item.user_id, item.id)), "image/png"
    return Response(data, media_type=media, headers={"Cache-Control": "private, max-age=3600"})
