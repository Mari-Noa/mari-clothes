from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app import settings
from app.features.push import service
from app.features.push.schemas import PushKey, SubscriptionIn
from app.features.users.routes import CurrentUser
from app.infra.db import get_db

router = APIRouter()
DB = Annotated[Session, Depends(get_db)]


@router.get("/push/key")
def key() -> PushKey:
    """The public key the browser needs to subscribe. 404 means notifications aren't set up on this server."""
    if not settings.VAPID_PUBLIC_KEY:
        raise HTTPException(404, "Notifications are not set up")
    return PushKey(public_key=settings.VAPID_PUBLIC_KEY)


@router.post("/push/subscriptions", status_code=204)
def subscribe(data: SubscriptionIn, user: CurrentUser, db: DB) -> Response:
    service.subscribe(db, user.id, data)
    return Response(status_code=204)


@router.delete("/push/subscriptions", status_code=204)
def unsubscribe(endpoint: str, user: CurrentUser, db: DB) -> Response:
    service.unsubscribe(db, user.id, endpoint)
    return Response(status_code=204)


@router.post("/push/test")
def test(user: CurrentUser, db: DB) -> dict[str, int]:
    """Sends a notification right now, to check it arrives."""
    return {
        "sent": service.send(db, user.id, "Mari Clothes", "Notifications work! See you tomorrow morning.")
    }
