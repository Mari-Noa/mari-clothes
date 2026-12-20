import hashlib
import hmac
import time
from io import BytesIO

from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

from app import settings

register_heif_opener()  # lets Pillow open iPhone HEIC photos
Image.MAX_IMAGE_PIXELS = 40_000_000  # refuse "decompression bomb" files far bigger than any phone photo

SIZES = {"full": 1600, "thumb": 400}


def is_image(data: bytes) -> bool:
    try:
        with Image.open(BytesIO(data)) as img:
            img.verify()
        return True
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        return False


def make_versions(data: bytes) -> dict[str, bytes]:
    """Turn any uploaded photo into JPEGs, rotated the right way up, with no EXIF (so no GPS location)."""
    with Image.open(BytesIO(data)) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
    versions = {}
    for name, size in SIZES.items():
        copy = img.copy()
        copy.thumbnail((size, size))
        out = BytesIO()
        copy.save(out, "JPEG", quality=85, optimize=True)  # no exif= argument, so nothing is copied over
        versions[name] = out.getvalue()
    return versions


def photo_key(user_id: int, item_id: int, size: str) -> str:
    ext = {"cutout": "webp", "mask": "png"}.get(
        size, "jpg"
    )  # the mask says what to keep, for editing by hand
    return f"{user_id}/{item_id}-{size}.{ext}"


def old_cutout_key(user_id: int, item_id: int) -> str:
    """Cut-outs made before they were saved as WebP. python -m app.features.closet.shrink converts them."""
    return f"{user_id}/{item_id}-cutout.png"


def upload_key(user_id: int, item_id: int) -> str:
    return f"{user_id}/{item_id}-upload"


# Photo links carry a signature instead of a login header, because an <img> tag can't send one.
# They last a day and are rounded to the hour, so the browser can cache them.
def signed_url(item_id: int, size: str) -> str:
    expires = (int(time.time()) // 3600 + 25) * 3600
    return f"/items/{item_id}/photo/{size}?expires={expires}&sig={_sign(item_id, size, expires)}"


def check_signature(item_id: int, size: str, expires: int, sig: str) -> bool:
    return expires > time.time() and hmac.compare_digest(sig, _sign(item_id, size, expires))


def _sign(item_id: int, size: str, expires: int) -> str:
    message = f"photo:{item_id}:{size}:{expires}".encode()
    return hmac.new(settings.JWT_SECRET.encode(), message, hashlib.sha256).hexdigest()[:32]
