from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

ThemeName = Literal["blush", "sage", "lavender", "latte"]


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
    is_admin: bool = False


class ProfileIn(BaseModel):
    """Only the fields sent are changed."""

    name: str | None = Field(None, min_length=1, max_length=80)
    city: str | None = Field(None, max_length=80)
    theme: ThemeName | None = None
