import logging
import os

from app import settings
from app.features.closet import cutout, photos
from app.features.closet.models import Item
from app.infra import db
from app.infra.storage import get_storage
from app.worker import celery_app

log = logging.getLogger(__name__)


@celery_app.task(max_retries=3, default_retry_delay=30)
def process_photo(item_id: int) -> None:
    """Make the full and thumbnail JPEGs from an upload, then delete the original (it may hold GPS data)."""
    storage = get_storage()
    with db.SessionLocal() as session:
        item = session.get(Item, item_id)
        if not item or item.photo_status != "processing":
            return
        upload = photos.upload_key(item.user_id, item.id)
        try:
            versions = photos.make_versions(storage.load(upload))
            for size, data in versions.items():
                storage.save(photos.photo_key(item.user_id, item.id, size), data)
            item.photo_status, item.photo_bytes = "ready", sum(len(v) for v in versions.values())
            if item.cutout_status == "wanted":
                item.cutout_status = "processing" if os.path.exists(settings.CUTOUT_MODEL) else "none"
        except Exception:
            log.exception("photo for item %s could not be processed", item_id)
            item.photo_status = "failed"
        session.commit()
        storage.delete(upload)
        queue_cutout = item.cutout_status == "processing"
    if queue_cutout:
        make_cutout.delay(item_id)  # its own job, so a slow or failed cut-out never holds up the photo


@celery_app.task(max_retries=3, default_retry_delay=30)
def make_cutout(item_id: int) -> None:
    """Remove the background from the full photo and save it as a see-through PNG next to the JPEGs."""
    # shortcut: cut-out PNGs (~40 KB each) are not counted in photo_bytes; add them if the storage panel drifts.
    storage = get_storage()
    with db.SessionLocal() as session:
        item = session.get(Item, item_id)
        if not item or item.cutout_status != "processing":
            return
        try:
            png = cutout.cut_out(storage.load(photos.photo_key(item.user_id, item.id, "full")))
            if png:
                storage.save(photos.photo_key(item.user_id, item.id, "cutout"), png)
            item.cutout_status = "ready" if png else "failed"
        except Exception:
            log.exception("cut-out for item %s failed", item_id)
            item.cutout_status = "failed"
        session.commit()
