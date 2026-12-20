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
PhotoSize = Literal["full", "thumb", "cutout"]


class Options(BaseModel):
    colors: list[str] = list(Color.__args__)
    seasons: list[str] = list(Season.__args__)
    tags: list[str] = list(Tag.__args__)


class SectionIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class SectionOut(BaseModel):
    id: int
    name: str
    custom: bool
    item_count: int


class ItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    section_id: int
    brand: str | None = Field(None, max_length=60)
    colors: list[Color] = []
    seasons: list[Season] = []
    tags: list[Tag] = []
    remove_background: bool = True  # make a see-through cut-out of the photo


class ItemPatch(BaseModel):
    """Only the fields sent are changed."""

    name: str | None = Field(None, min_length=1, max_length=100)
    section_id: int | None = None
    brand: str | None = Field(None, max_length=60)
    colors: list[Color] | None = None
    seasons: list[Season] | None = None
    tags: list[Tag] | None = None


class ItemOut(BaseModel):
    id: int
    name: str
    section_id: int
    brand: str | None
    colors: list[str]
    seasons: list[str]
    tags: list[str]
    photo_status: str
    thumb_url: str | None
    photo_url: str | None
    cutout_status: str = "none"
    cutout_url: str | None = None
    wear_count: int = 0
    last_worn: date | None = None
    slot: str | None = (
        None  # in outfits only: top, bottom, dress, shoes, coat, bag or jewelry, for the layout
    )
