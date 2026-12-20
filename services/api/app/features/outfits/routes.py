from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.features.closet.schemas import Tag
from app.features.outfits.repository import OutfitRepository
from app.features.outfits.schemas import (
    DislikeIn,
    OutfitIn,
    OutfitOut,
    OutfitPatch,
    PackingOut,
    SuggestionOut,
    TodayOut,
)
from app.features.outfits.service import OutfitService
from app.features.users.routes import CurrentUser
from app.features.users.service import AuthError
from app.infra.db import get_db

router = APIRouter()


def get_service(db: Annotated[Session, Depends(get_db)]) -> OutfitService:
    return OutfitService(OutfitRepository(db))


Service = Annotated[OutfitService, Depends(get_service)]


@router.get("/outfits/suggestions")
def suggestions(
    user: CurrentUser,
    service: Service,
    tag: Tag | None = None,
    item_id: int | None = None,
    count: Annotated[int, Query(ge=1, le=10)] = 3,
) -> list[SuggestionOut]:
    """Outfit ideas: general, for an occasion (tag), or built around one item (item_id)."""
    return service.suggestions(user.id, tag, item_id, count)


@router.get("/outfits/today")
def today(user: CurrentUser, service: Service, count: Annotated[int, Query(ge=1, le=10)] = 3) -> TodayOut:
    """Outfit of the day: ideas that suit the weather in the city on your profile."""
    return service.today_ideas(user, count)


@router.get("/outfits/packing")
def packing(
    user: CurrentUser,
    service: Service,
    start: date,
    end: date,
    city: Annotated[str | None, Query(max_length=80)] = None,
) -> PackingOut:
    """A packing list for a trip: an outfit for each day's forecast in the city (your own city if none is given)."""
    place = (city or user.city or "").strip()
    if not place:
        raise AuthError(422, "Which city? Add one to the trip or to your profile")
    return service.packing(user.id, place, start, end)


@router.get("/outfits")
def outfits(user: CurrentUser, service: Service) -> list[OutfitOut]:
    return service.outfits(user.id)


@router.post("/outfits", status_code=201)
def add_outfit(data: OutfitIn, user: CurrentUser, service: Service) -> OutfitOut:
    return service.add(user.id, data)


@router.post("/outfits/dislikes", status_code=204)
def dislike(data: DislikeIn, user: CurrentUser, service: Service) -> Response:
    """👎 on an idea: these pieces together count against future ideas."""
    service.dislike(user.id, data.item_ids)
    return Response(status_code=204)


@router.patch("/outfits/{outfit_id}")
def update_outfit(outfit_id: int, data: OutfitPatch, user: CurrentUser, service: Service) -> OutfitOut:
    return service.update(user.id, outfit_id, data)


@router.delete("/outfits/{outfit_id}", status_code=204)
def delete_outfit(outfit_id: int, user: CurrentUser, service: Service) -> Response:
    service.delete(user.id, outfit_id)
    return Response(status_code=204)
