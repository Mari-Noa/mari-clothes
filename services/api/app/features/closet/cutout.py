"""Background removal: a small AI model (U²-Net, "silueta" size) finds the clothing, the rest turns see-through.

It runs on the Pi's CPU inside the photo worker, about a second a photo. No outside service, no cost.
"""

from functools import cache
from io import BytesIO

import numpy as np
from PIL import Image, ImageFilter

from app import settings

SIZE = 320  # the model looks at a 320×320 copy, then the mask is stretched back to the real size
MEAN, STD = np.array([0.485, 0.456, 0.406]), np.array([0.229, 0.224, 0.225])


@cache
def _session():
    import onnxruntime  # loaded on first use, so the api pods never pay for it

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 2  # leave the other Pi cores for the api and database
    options.enable_cpu_mem_arena = False  # give memory back after each photo instead of keeping a big pool
    return onnxruntime.InferenceSession(settings.CUTOUT_MODEL, options, providers=["CPUExecutionProvider"])


def mask_of(img: Image.Image) -> Image.Image:
    """A greyscale picture: white where the clothing is, black for the background."""
    small = np.asarray(img.convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), dtype=np.float32)
    small = (small / max(small.max(), 1) - MEAN) / STD
    batch = small.transpose(2, 0, 1)[None].astype(np.float32)
    session = _session()
    pred = session.run(None, {session.get_inputs()[0].name: batch})[0][0, 0]
    pred = (pred - pred.min()) / max(pred.max() - pred.min(), 1e-6)
    return Image.fromarray((pred * 255).astype(np.uint8)).resize(img.size, Image.LANCZOS)


def cut_out(jpeg: bytes, size: int = 800) -> bytes | None:
    """A see-through WebP of just the clothing, trimmed to its edges. None when the model finds almost nothing."""
    with Image.open(BytesIO(jpeg)) as img:
        img = img.convert("RGB")
        img.thumbnail((size, size))
    mask = mask_of(img).filter(ImageFilter.GaussianBlur(1))  # soften jagged edges
    if np.asarray(mask).mean() < 255 * 0.03:  # under 3% of the photo: the model missed, keep the original
        return None
    img.putalpha(mask)
    img = img.crop(mask.point(lambda v: 255 if v > 24 else 0).getbbox())
    return to_webp(img)


def to_webp(img: Image.Image) -> bytes:
    """WebP keeps the see-through edges like PNG does, at about a tenth of the size (~30 KB instead of ~300 KB)."""
    out = BytesIO()
    img.save(out, "WEBP", quality=85, method=4)  # method 4: good squeeze without making the Pi work too long
    return out.getvalue()
