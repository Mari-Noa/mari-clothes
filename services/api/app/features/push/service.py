import json
import logging

from pywebpush import WebPushException, webpush
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import settings
from app.features.push.models import PushSubscription
from app.features.push.schemas import SubscriptionIn

log = logging.getLogger(__name__)


def subscribe(db: Session, user_id: int, data: SubscriptionIn) -> None:
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if not sub:
        sub = PushSubscription(endpoint=data.endpoint)
        db.add(sub)
    sub.user_id, sub.p256dh, sub.auth = (
        user_id,
        data.keys.p256dh,
        data.keys.auth,
    )  # a shared device moves over
    db.commit()


def unsubscribe(db: Session, user_id: int, endpoint: str) -> None:
    db.execute(
        delete(PushSubscription).where(
            PushSubscription.user_id == user_id, PushSubscription.endpoint == endpoint
        )
    )
    db.commit()


def send(db: Session, user_id: int, title: str, body: str) -> int:
    """Sends to every device of this user. Returns how many got it. Forgets devices that unsubscribed."""
    sent = 0
    for sub in db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id)):
        try:
            webpush(
                {"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                json.dumps({"title": title, "body": body}),
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                timeout=10,
            )
            sent += 1
        except WebPushException as e:
            status = e.response.status_code if e.response is not None else None
            if status in (404, 410):  # the browser dropped this subscription for good
                db.delete(sub)
            else:
                log.warning("push to user %s failed: %s", user_id, e)
    db.commit()
    return sent
