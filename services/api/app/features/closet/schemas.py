from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

# Fixed word lists keep filters reliable ("navy" is always "navy", never "Navy blue").
Color = Literal[
    "black", "white", "grey", "beige", "brown", "red", "orange", "yellow",
    "green", "blue", "navy", "purple", "pink", "gold", "silver", "multicolor",
]  # fmt: skip
Season = Literal["spring", "summer", "autumn", "winter"]
Tag = Literal["everyday", "work", "sport", "party", "date", "formal"]
Warmth = Literal["light", "medium", "warm"]  # optional: how warm it keeps you
Pattern = Literal["stripes", "checks", "dots", "floral", "animal", "print"]  # optional: empty means plain
PhotoSize = Literal["full", "thumb", "cutout", "mask"]


class Options(BaseModel):
    colors: list[str] = list(Color.__args__)
    seasons: list[str] = list(Season.__args__)
    tags: list[str] = list(Tag.__args__)
    warmths: list[str] = list(Warmth.__args__)
    patterns: list[str] = list(Pattern.__args__)


class SectionIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class SectionOut(BaseModel):
    id: int
    name: str
    custom: bool
    item_count: int


class ItemIn(BaseModel):
    name: str = Field("", max_length=100)  # optional: an empty name shows as colour + kind, e.g. "Navy top"
    section_id: int
    brand: str | None = Field(None, max_length=60)
    colors: list[Color] = []
    seasons: list[Season] = []
    tags: list[Tag] = []
    warmth: Warmth | None = None
    pattern: Pattern | None = None
    rain_ok: bool = True
    remove_background: bool = True  # make a see-through cut-out of the photo
    draft: bool = False  # many photos at once: details are filled in afterwards


class ItemPatch(BaseModel):
    """Only the fields sent are changed."""

    name: str | None = Field(None, max_length=100)
    section_id: int | None = None
    brand: str | None = Field(None, max_length=60)
    colors: list[Color] | None = None
    seasons: list[Season] | None = None
    tags: list[Tag] | None = None
    warmth: Warmth | None = None  # like brand, sending null clears it
    pattern: Pattern | None = None
    rain_ok: bool | None = None
    draft: Literal[False] | None = None  # False finishes a draft; it then needs every detail


class Stroke(BaseModel):
    """One brush dab in the cut-out editor. x, y: where on the photo (0-1); r: brush size, a share of its width."""

    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    r: float = Field(ge=0.002, le=0.3)
    erase: bool  # True wipes the background away, False brings the photo back


class CutoutEdit(BaseModel):
    strokes: list[Stroke] = Field(min_length=1, max_length=5000)


class ItemOut(BaseModel):
    id: int
    name: str
    named: bool = True  # False: the owner left it empty and name is made from colour + kind
    section_id: int
    brand: str | None
    colors: list[str]
    seasons: list[str]
    tags: list[str]
    warmth: str | None = None
    pattern: str | None = None
    rain_ok: bool = True
    photo_status: str
    thumb_url: str | None
    photo_url: str | None
    cutout_status: str = "none"
    cutout_url: str | None = None
    mask_url: str | None = None  # what the cut-out keeps (white) and drops (black), for the editor
    wear_count: int = 0
    last_worn: date | None = None
    draft: bool = False
    slot: str | None = (
        None  # in outfits only: top, bottom, dress, shoes, coat, bag or jewelry, for the layout
    )
