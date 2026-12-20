from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import read_access_token
from app.features.users.models import User
from app.features.users.repository import UserRepository
from app.features.users.schemas import InviteOut, LoginIn, ProfileIn, RefreshIn, SignupIn, Tokens, UserOut
from app.features.users.service import UserService
from app.infra.db import get_db

router = APIRouter()
bearer = HTTPBearer(auto_error=False)


def get_service(db: Annotated[Session, Depends(get_db)]) -> UserService:
    return UserService(UserRepository(db))


def current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Every route that takes this only ever sees the logged-in user's own data."""
    user_id = read_access_token(creds.credentials) if creds else None
    user = UserRepository(db).get(user_id) if user_id else None
    if not user:
        raise HTTPException(401, "Not logged in", headers={"WWW-Authenticate": "Bearer"})
    return user


Service = Annotated[UserService, Depends(get_service)]
CurrentUser = Annotated[User, Depends(current_user)]


@router.post("/auth/signup", status_code=201)
def signup(data: SignupIn, service: Service) -> Tokens:
    return service.signup(data)


@router.post("/auth/login")
def login(data: LoginIn, service: Service) -> Tokens:
    return service.login(data)


@router.post("/auth/refresh")
def refresh(data: RefreshIn, service: Service) -> Tokens:
    return service.refresh(data.refresh_token)


@router.post("/auth/logout", status_code=204)
def logout(data: RefreshIn, service: Service) -> Response:
    service.logout(data.refresh_token)
    return Response(status_code=204)


@router.get("/invites")
def invites(user: CurrentUser, service: Service) -> list[InviteOut]:
    """Your invite codes, newest first. Each lets one friend sign up."""
    return service.invites(user)


@router.post("/invites", status_code=201)
def make_invite(user: CurrentUser, service: Service) -> InviteOut:
    return service.make_invite(user)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/me")
def update_me(data: ProfileIn, user: CurrentUser, service: Service) -> UserOut:
    return UserOut.model_validate(service.update_profile(user, data))
