from pydantic import BaseModel, Field


class Keys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class SubscriptionIn(BaseModel):
    """Exactly what the browser's pushManager.subscribe() returns, as JSON."""

    endpoint: str = Field(pattern=r"^https://", max_length=1000)
    keys: Keys


class PushKey(BaseModel):
    public_key: str
