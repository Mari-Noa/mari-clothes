"""Auto-tagging: name the main colours of a piece of clothing from its photo.

No AI: every pixel gets one of the closet's colour words by its hue, brightness and how strong the colour is,
and the words that cover enough of the clothing win. A cut-out is best (its see-through background is skipped);
a plain photo is judged by its middle, where the clothing usually is.
"""

from collections import Counter
from io import BytesIO

import numpy as np
from PIL import Image

MIN_SHARE = 0.2  # a colour must cover a fifth of the clothing to count
MAX_COLORS = 2


def name_of(h: float, s: float, v: float) -> str:
    """One pixel's colour word. h is 0-360, s and v are 0-1."""
    if v < 0.2:
        return "black"
    if s < 0.15:
        return "white" if v > 0.85 else "grey" if v > 0.3 else "black"
    if h < 15 or h >= 345:
        return "pink" if v > 0.7 and s < 0.5 else "red"
    if h < 45:
        if v < 0.55:
            return "brown"
        return "beige" if s < 0.45 else "orange"
    if h < 65:
        if s < 0.4 and v > 0.6:
            return "beige"
        return "green" if v < 0.55 else "yellow"  # dark yellow looks olive
    if h < 170:
        return "green"
    if h < 250:
        return "navy" if s > 0.5 and v < 0.55 else "blue"
    if h < 290:
        return "purple"
    return "purple" if v < 0.5 else "pink"


def colors_of(image: bytes) -> list[str]:
    """Up to two colour words, the biggest first. Empty when nothing covers enough of the picture."""
    with Image.open(BytesIO(image)) as img:
        img.thumbnail((64, 64))
        if img.mode == "RGBA":
            keep = np.asarray(img.getchannel("A")) > 128  # only the clothing, not the see-through background
        else:
            w, h = img.size
            img = img.crop((w // 5, h // 5, w - w // 5, h - h // 5))
            keep = np.ones((img.size[1], img.size[0]), bool)
        hsv = np.asarray(img.convert("RGB").convert("HSV"), dtype=np.float32) / 255
    pixels = hsv[keep]
    if not len(pixels):
        return []
    counts = Counter(name_of(h * 360, s, v) for h, s, v in pixels)
    total = len(pixels)
    return [name for name, n in counts.most_common(MAX_COLORS) if n / total >= MIN_SHARE]
