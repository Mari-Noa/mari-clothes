from typing import Literal
from zoneinfo import available_timezones

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

ThemeName = Literal[
    "blush",
    "sage",
    "lavender",
    "latte",
    "aloha",
    "hotcore",
    "rouge",
    "chrome",
    "tokyo",
    "mono",
    "garden",
    "desktop",
    "collage",
]
# Where a theme's picture goes: a banner on the home page, or behind every screen.
PhotoMode = Literal["banner", "background"]


class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=80)
    invite_code: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class RefreshIn(BaseModel):
    refresh_token: str


class Tokens(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    city: str | None
    theme: ThemeName
    photo_mode: PhotoMode = "banner"
    vibe_cards: bool = True
    weekday_style: bool = True
    morning_at: str = "07:30"
    time_zone: str = "Asia/Jerusalem"
    is_admin: bool = False


class ProfileIn(BaseModel):
    """Only the fields sent are changed."""

    name: str | None = Field(None, min_length=1, max_length=80)
    city: str | None = Field(None, max_length=80)
    theme: ThemeName | None = None
    photo_mode: PhotoMode | None = None
    vibe_cards: bool | None = None
    weekday_style: bool | None = None
    # A quarter hour, like 07:15: the notification job runs every 15 minutes.
    morning_at: str | None = Field(None, pattern=r"^([01]\d|2[0-3]):(00|15|30|45)$")
    time_zone: str | None = Field(None, max_length=60)

    @field_validator("time_zone")
    @classmethod
    def known_zone(cls, zone: str | None) -> str | None:
        if zone is not None and zone not in available_timezones():
            raise ValueError("Unknown time zone")
        return zone


class InviteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    used: bool
