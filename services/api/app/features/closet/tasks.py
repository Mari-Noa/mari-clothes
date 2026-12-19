import logging

from app.features.closet import photos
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
        except Exception:
            log.exception("photo for item %s could not be processed", item_id)
            item.photo_status = "failed"
        session.commit()
        storage.delete(upload)
