from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.features.admin import service
from app.features.admin.schemas import Overview, ProblemItem, UserRow
from app.features.closet.models import Item
from app.features.closet.routes import get_service as get_closet
from app.features.closet.schemas import ItemOut
from app.features.friends.schemas import FriendCloset
from app.features.users.models import User
from app.features.users.routes import CurrentUser
from app.infra.db import get_db


def admin_user(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(403, "Admins only")
    return user


# Every route here needs an admin login, checked once for the whole router.
router = APIRouter(prefix="/admin", dependencies=[Depends(admin_user)])
DB = Annotated[Session, Depends(get_db)]


@router.get("/overview")
def overview(db: DB, request: Request) -> Overview:
    return service.overview(db, request.app.version)


@router.get("/users")
def users(db: DB) -> list[UserRow]:
    return service.users(db)


@router.get("/users/{user_id}/closet")
def closet(user_id: int, db: DB) -> FriendCloset:
    """Anyone's closet, read only."""
    owner = db.get(User, user_id)
    if not owner:
        raise HTTPException(404, "User not found")
    closets = get_closet(db)
    return FriendCloset(
        name=owner.name,
        sections=[s for s in closets.sections(user_id) if s.item_count],
        items=closets.items(user_id),
    )


@router.get("/problems")
def problems(db: DB) -> list[ProblemItem]:
    return service.problems(db)


@router.post("/items/{item_id}/cutout", status_code=202)
def retry_cutout(item_id: int, db: DB) -> ItemOut:
    item = db.get(Item, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    return get_closet(db).request_cutout(item.user_id, item.id)
