"""Closet numbers for Grafana: accounts, items, outfits, photo storage, database size and queue length.

Every API pod reports the same totals, so dashboards should use max(), not sum().
"""

import logging

from prometheus_client import REGISTRY, Counter
from prometheus_client.core import GaugeMetricFamily
from prometheus_client.registry import Collector
from sqlalchemy import func, select, text

from app import settings
from app.features.closet.models import Item
from app.features.outfits.models import Outfit
from app.features.users.models import User
from app.infra import db

log = logging.getLogger(__name__)

# Counted per API pod, so dashboards sum() this one.
SUGGESTIONS = Counter("mari_suggestions", "Outfit suggestions asked for", ["kind"])


class ClosetStats(Collector):
    def describe(self):
        return []  # skip the trial collect at registration, when the database may not be up yet

    def collect(self):
        try:
            with db.SessionLocal() as session:
                yield GaugeMetricFamily("mari_users", "Accounts", session.scalar(select(func.count(User.id))))
                yield GaugeMetricFamily(
                    "mari_items", "Clothing items", session.scalar(select(func.count(Item.id)))
                )
                yield GaugeMetricFamily(
                    "mari_outfits", "Saved outfits", session.scalar(select(func.count(Outfit.id)))
                )
                yield GaugeMetricFamily(
                    "mari_photo_bytes",
                    "Size of all stored photos (full, thumbnail, cut-out and its outline)",
                    session.scalar(select(func.coalesce(func.sum(Item.photo_bytes + Item.cutout_bytes), 0))),
                )
                waiting = select(func.count(Item.id)).where(Item.photo_status == "processing")
                yield GaugeMetricFamily(
                    "mari_photos_processing", "Photos waiting for the worker", session.scalar(waiting)
                )
                failed = select(func.count(Item.id)).where(Item.photo_status == "failed")
                yield GaugeMetricFamily(
                    "mari_photos_failed", "Photos the worker could not read", session.scalar(failed)
                )
                if session.bind.dialect.name == "postgresql":
                    size = session.scalar(text("select pg_database_size(current_database())"))
                    yield GaugeMetricFamily("mari_database_bytes", "Size of the Postgres database", size)
            if settings.REDIS_URL:
                import redis

                queued = redis.Redis.from_url(settings.REDIS_URL, socket_timeout=2).llen("celery")
                yield GaugeMetricFamily("mari_queue_jobs", "Jobs waiting in the task queue", queued)
        except Exception:
            log.exception("closet metrics unavailable")  # /metrics keeps working with what it has


REGISTRY.register(ClosetStats())
