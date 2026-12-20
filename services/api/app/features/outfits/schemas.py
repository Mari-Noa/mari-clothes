from datetime import date
from typing import Annotated

from pydantic import BaseModel, Field

from app.features.closet.schemas import ItemOut


class SuggestionOut(BaseModel):
    items: list[ItemOut]
    reason: str


Share = Annotated[float, Field(ge=0, le=1)]
Size = Annotated[float, Field(ge=0.1, le=1)]
Turn = Annotated[float, Field(ge=-180, le=180)]
# x and y of the piece's top-left corner, and its width, as parts of the board's width and height,
# and (optional, saved since v1.16) how far it's turned, in degrees.
Spot = tuple[Share, Share, Size] | tuple[Share, Share, Size, Turn]


class OutfitIn(BaseModel):
    name: str = Field("My outfit", min_length=1, max_length=80)
    item_ids: list[int] = Field(min_length=1, max_length=12)
    layout: dict[int, Spot] | None = None  # from the outfit builder


class DislikeIn(BaseModel):
    item_ids: list[int] = Field(min_length=1, max_length=12)


class OutfitPatch(BaseModel):
    """Only the fields sent are changed."""

    name: str | None = Field(None, min_length=1, max_length=80)
    favorite: bool | None = None


class OutfitOut(BaseModel):
    id: int
    name: str
    favorite: bool
    items: list[ItemOut]
    layout: dict[int, Spot] | None = None


class WeatherOut(BaseModel):
    city: str
    high: float
    low: float
    rain: int
    sky: str
    feel: str  # hot, warm, mild, cool or cold


class TodayOut(BaseModel):
    weather: WeatherOut | None  # None: no city on the profile, or no forecast right now
    ideas: list[SuggestionOut]


class TripDayOut(BaseModel):
    day: date
    weather: WeatherOut | None  # None: too far ahead for a forecast, so the outfit follows the season
    items: list[ItemOut]


class PackingOut(BaseModel):
    city: str
    days: list[TripDayOut]
    pack: list[ItemOut]  # every piece once, in outfit-slot order, so it reads like a packing list
