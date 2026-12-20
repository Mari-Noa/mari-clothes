"""One-time: turn the old PNG cut-outs into WebP (about 10x smaller). Safe to run twice.

On the Pi:  kubectl -n mari-clothes exec deploy/worker -- python -m app.features.closet.shrink
"""

from io import BytesIO

from PIL import Image
from sqlalchemy import select

from app.features.closet import photos
from app.features.closet.cutout import to_webp
from app.features.closet.models import Item
from app.infra import db
from app.infra.storage import get_storage


def shrink() -> tuple[int, int]:
    """Returns how many cut-outs were converted and how many bytes that saved."""
    storage, count, saved = get_storage(), 0, 0
    with db.SessionLocal() as session:
        for item in session.scalars(select(Item).where(Item.cutout_status == "ready")):
            old = photos.old_cutout_key(item.user_id, item.id)
            try:
                png = storage.load(old)
            except Exception:  # noqa: BLE001, S112 - "not found" is a different error in the folder and in Garage
                continue  # already WebP
            with Image.open(BytesIO(png)) as img:
                webp = to_webp(img.convert("RGBA"))
            storage.save(photos.photo_key(item.user_id, item.id, "cutout"), webp)
            storage.delete(old)  # only after the new one is saved, so nothing is ever lost
            count, saved = count + 1, saved + len(png) - len(webp)
    return count, saved


if __name__ == "__main__":
    count, saved = shrink()
    print(f"Converted {count} cut-outs, saved {saved / 1_000_000:.1f} MB")
