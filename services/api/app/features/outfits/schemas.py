from pydantic import BaseModel, Field

from app.features.closet.schemas import ItemOut


class SuggestionOut(BaseModel):
    items: list[ItemOut]
    reason: str


class OutfitIn(BaseModel):
    name: str = Field("My outfit", min_length=1, max_length=80)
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
