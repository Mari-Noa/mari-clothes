import logging

from celery.schedules import crontab
from sqlalchemy import select

from app import settings
from app.features.outfits.repository import OutfitRepository
from app.features.outfits.service import OutfitService
from app.features.push import service
from app.features.push.models import PushSubscription
from app.features.users.models import User
from app.infra import db
from app.worker import celery_app

log = logging.getLogger(__name__)


@celery_app.task
def morning_outfits() -> None:
    """Every morning: today's weather and one outfit idea, to everyone who turned notifications on."""
    if not settings.VAPID_PRIVATE_KEY:
        return
    with db.SessionLocal() as session:
        users = session.scalars(select(User).where(User.id.in_(select(PushSubscription.user_id).distinct())))
        for user in list(users):
            try:
                today = OutfitService(OutfitRepository(session)).today_ideas(user, 1)
                w = today.weather
                title = f"{round(w.high)}° and {w.sky} today" if w else "Your outfit for today"
                body = (
                    " + ".join(i.name for i in today.ideas[0].items)
                    if today.ideas
                    else "Add a few clothes to get ideas"
                )
                service.send(session, user.id, title, body)
            except Exception:
                log.exception(
                    "morning outfit for user %s failed", user.id
                )  # one bad user doesn't stop the rest


# shortcut: one send time for everyone, in the Pis' time zone; store a time and zone per user if friends abroad join.
celery_app.conf.timezone = "Asia/Jerusalem"
celery_app.conf.beat_schedule = {
    "morning-outfits": {"task": morning_outfits.name, "schedule": crontab(hour=7, minute=30)},
}
