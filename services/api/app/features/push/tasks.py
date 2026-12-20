import logging
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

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


def is_morning(user: User, now: datetime) -> bool:
    """Is it the user's morning time, in their time zone? now is rounded down to its quarter hour."""
    local = now.astimezone(ZoneInfo(user.time_zone))
    return f"{local.hour:02}:{local.minute // 15 * 15:02}" == user.morning_at


@celery_app.task
def morning_outfits(now: datetime | None = None) -> None:
    """Every 15 minutes: today's weather and one outfit idea, to each user whose morning time it is now."""
    if not settings.VAPID_PRIVATE_KEY:
        return
    now = now or datetime.now(UTC)
    with db.SessionLocal() as session:
        users = session.scalars(select(User).where(User.id.in_(select(PushSubscription.user_id).distinct())))
        for user in [u for u in users if is_morning(u, now)]:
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


celery_app.conf.timezone = "Asia/Jerusalem"
celery_app.conf.beat_schedule = {
    # Each user picks a quarter hour in their own time zone, so the job checks every quarter hour.
    "morning-outfits": {"task": morning_outfits.name, "schedule": crontab(minute="*/15")},
}
