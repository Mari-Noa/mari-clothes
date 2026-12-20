import os
import time
from datetime import date, timedelta

from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from app import settings
from app.features.admin import cluster
from app.features.admin.schemas import Check, Counts, Overview, ProblemItem, UserRow
from app.features.closet.models import Item, Wear
from app.features.closet.service import display_name
from app.features.friends.models import Friendship
from app.features.outfits.models import Outfit
from app.features.push.models import PushSubscription
from app.features.users.models import User
from app.infra import weather
from app.infra.storage import get_storage


def _count(db: Session, query) -> int:
    return db.scalar(select(func.count()).select_from(query.subquery())) or 0


def _per_user(db: Session, column, *where) -> dict[int, int]:
    """user id → how many rows of that table belong to them."""
    rows = db.execute(select(column, func.count()).where(*where).group_by(column))
    return {user_id: n for user_id, n in rows}


def counts(db: Session) -> Counts:
    week_ago = date.today() - timedelta(days=7)
    database_bytes = queue_jobs = None
    if db.bind.dialect.name == "postgresql":
        database_bytes = db.scalar(text("select pg_database_size(current_database())"))
    if settings.REDIS_URL:
        import redis

        queue_jobs = redis.Redis.from_url(settings.REDIS_URL, socket_timeout=2).llen("celery")
    return Counts(
        users=_count(db, select(User.id)),
        items=_count(db, select(Item.id)),
        outfits=_count(db, select(Outfit.id)),
        friendships=_count(db, select(Friendship.id).where(Friendship.accepted)),
        wears_this_week=_count(db, select(Wear.id).where(Wear.worn_on >= week_ago)),
        photos_processing=_count(db, select(Item.id).where(Item.photo_status == "processing")),
        photos_failed=_count(db, select(Item.id).where(Item.photo_status == "failed")),
        cutouts_ready=_count(db, select(Item.id).where(Item.cutout_status == "ready")),
        cutouts_failed=_count(db, select(Item.id).where(Item.cutout_status == "failed")),
        push_devices=_count(db, select(PushSubscription.id)),
        photo_bytes=db.scalar(select(func.coalesce(func.sum(Item.photo_bytes + Item.cutout_bytes), 0))),
        database_bytes=database_bytes,
        queue_jobs=queue_jobs,
    )


def _check(name: str, test) -> Check:
    """Runs one test; it returns a short detail, or raises when something is wrong."""
    start = time.monotonic()
    try:
        detail = test()
        return Check(name=name, ok=True, detail=f"{detail} ({(time.monotonic() - start) * 1000:.0f} ms)")
    except Exception as e:  # noqa: BLE001  (any failure is the answer: show it, don't crash the panel)
        return Check(name=name, ok=False, detail=str(e)[:200] or type(e).__name__)


def checks(db: Session) -> list[Check]:
    def storage():
        store, key = get_storage(), "health/admin-check"
        store.save(key, b"ok")
        assert store.load(key) == b"ok", "read back something else"
        store.delete(key)
        return "photos can be saved and read"

    def queue():
        if not settings.REDIS_URL:
            return "runs inside the api (local dev)"
        import redis

        redis.Redis.from_url(settings.REDIS_URL, socket_timeout=2).ping()
        return "Redis answers"

    def forecast():
        w = weather.today("Tel Aviv")
        assert w, "Open-Meteo did not answer"
        return f"Tel Aviv {round(w.high)}°, {w.sky}"

    def required(setting: str, value: object, note: str):
        def test():
            assert value, f"{setting} is not set"
            return note

        return test

    return [
        _check("Database", lambda: db.execute(text("select 1")) and "answers"),
        _check("Task queue", queue),
        _check("Photo storage", storage),
        _check("Weather", forecast),
        _check(
            "Background removal model",
            required("CUTOUT_MODEL", os.path.exists(settings.CUTOUT_MODEL), "found"),
        ),
        _check("Notifications", required("VAPID keys", settings.VAPID_PRIVATE_KEY, "keys are set")),
        _check("Metrics", required("METRICS_URL", settings.METRICS_URL, settings.METRICS_URL)),
    ]


def overview(db: Session, version: str) -> Overview:
    disks, pis = cluster.disks_and_pis()
    return Overview(version=version, counts=counts(db), checks=checks(db), disks=disks, pis=pis)


def users(db: Session) -> list[UserRow]:
    week_ago = date.today() - timedelta(days=7)
    items = _per_user(db, Item.user_id)
    outfits = _per_user(db, Outfit.user_id)
    wears = _per_user(db, Wear.user_id, Wear.worn_on >= week_ago)
    devices = _per_user(db, PushSubscription.user_id)
    sent = _per_user(db, Friendship.from_id, Friendship.accepted)
    got = _per_user(db, Friendship.to_id, Friendship.accepted)
    photo_bytes = dict(
        db.execute(
            select(Item.user_id, func.sum(Item.photo_bytes + Item.cutout_bytes)).group_by(Item.user_id)
        ).all()
    )
    return [
        UserRow(
            id=u.id,
            name=u.name,
            email=u.email,
            city=u.city,
            created_at=u.created_at,
            items=items.get(u.id, 0),
            outfits=outfits.get(u.id, 0),
            friends=sent.get(u.id, 0) + got.get(u.id, 0),
            wears_this_week=wears.get(u.id, 0),
            photo_bytes=photo_bytes.get(u.id) or 0,
            push_devices=devices.get(u.id, 0),
        )
        for u in db.scalars(select(User).order_by(User.created_at.desc(), User.id.desc()))
    ]


def problems(db: Session) -> list[ProblemItem]:
    """Photos the worker couldn't read and cut-outs that failed, newest first."""
    rows = db.execute(
        select(Item, User.name)
        .join(User, User.id == Item.user_id)
        .where(or_(Item.photo_status == "failed", Item.cutout_status == "failed"))
        .order_by(Item.id.desc())
        .limit(50)
    )
    return [
        ProblemItem(
            id=i.id,
            name=display_name(i),
            owner=owner,
            photo_status=i.photo_status,
            cutout_status=i.cutout_status,
        )
        for i, owner in rows
    ]
