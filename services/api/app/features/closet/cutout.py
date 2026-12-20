"""Background removal: a small AI model (U²-Net, "silueta" size) finds the clothing, the rest turns see-through.

It runs on the Pi's CPU inside the photo worker, about a second a photo. No outside service, no cost.
"""

from functools import cache
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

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


SIZE_OUT = 800  # cut-outs and their masks are this big on the longest side


def photo_of(jpeg: bytes) -> Image.Image:
    with Image.open(BytesIO(jpeg)) as img:
        img = img.convert("RGB")
        img.thumbnail((SIZE_OUT, SIZE_OUT))
    return img


def ai_mask(img: Image.Image) -> Image.Image:
    return mask_of(img).filter(ImageFilter.GaussianBlur(1))  # soften jagged edges


def paint(mask: Image.Image, strokes: list[dict]) -> Image.Image:
    """Apply brush dabs from the editor: x, y and r are shares of the photo's width/height, erase or bring back."""
    mask = mask.copy()
    draw = ImageDraw.Draw(mask)
    w, h = mask.size
    for s in strokes:
        x, y, r = s["x"] * w, s["y"] * h, s["r"] * w
        draw.ellipse((x - r, y - r, x + r, y + r), fill=0 if s["erase"] else 255)
    return mask


def finish(img: Image.Image, mask: Image.Image) -> bytes | None:
    """A see-through WebP of just the clothing, trimmed to its edges. None when the mask covers almost nothing."""
    if np.asarray(mask).mean() < 255 * 0.03:  # under 3% of the photo: nothing to show, keep the original
        return None
    img = img.copy()
    img.putalpha(mask)
    return to_webp(img.crop(mask.point(lambda v: 255 if v > 24 else 0).getbbox()))


def mask_png(mask: Image.Image) -> bytes:
    out = BytesIO()
    mask.save(out, "PNG", optimize=True)  # black and white with soft edges: a few KB
    return out.getvalue()


def to_webp(img: Image.Image) -> bytes:
    """WebP keeps the see-through edges like PNG does, at about a tenth of the size (~30 KB instead of ~300 KB)."""
    out = BytesIO()
    img.save(out, "WEBP", quality=85, method=4)  # method 4: good squeeze without making the Pi work too long
    return out.getvalue()
