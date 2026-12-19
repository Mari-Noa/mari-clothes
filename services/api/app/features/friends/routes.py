from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.features.closet.routes import get_service as get_closet
from app.features.friends.repository import FriendRepository
from app.features.friends.schemas import FriendCloset, FriendIn, FriendsOut
from app.features.friends.service import FriendService
from app.features.users.routes import CurrentUser
from app.infra.db import get_db

router = APIRouter()


def get_service(db: Annotated[Session, Depends(get_db)]) -> FriendService:
    return FriendService(FriendRepository(db), get_closet(db))


Service = Annotated[FriendService, Depends(get_service)]


@router.get("/friends")
def friends(user: CurrentUser, service: Service) -> FriendsOut:
    return service.friends(user.id)


@router.post("/friends", status_code=201)
def ask(data: FriendIn, user: CurrentUser, service: Service) -> FriendsOut:
    return service.ask(user.id, data.email)


@router.post("/friends/{friendship_id}/accept")
def accept(friendship_id: int, user: CurrentUser, service: Service) -> FriendsOut:
    return service.accept(user.id, friendship_id)


@router.delete("/friends/{friendship_id}")
def remove(friendship_id: int, user: CurrentUser, service: Service) -> FriendsOut:
    return service.remove(user.id, friendship_id)


@router.get("/friends/{friend_user_id}/closet")
def closet(friend_user_id: int, user: CurrentUser, service: Service) -> FriendCloset:
    return service.closet(user.id, friend_user_id)
