from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app import settings
from app.infra.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    name: Mapped[str] = mapped_column(String(80))
    city: Mapped[str | None] = mapped_column(String(80))
    theme: Mapped[str] = mapped_column(String(20), default="blush")
    photo_mode: Mapped[str] = mapped_column(String(10), default="banner", server_default="banner")
    # Outfit cards dress for their vibe; off keeps every card in the user's own theme.
    vibe_cards: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    # Today's outfits lean towards work pieces on weekdays and away from them at the weekend.
    weekday_style: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    # The morning outfit notification: when, in the user's own time zone.
    morning_at: Mapped[str] = mapped_column(String(5), default="07:30", server_default="07:30")
    time_zone: Mapped[str] = mapped_column(
        String(60), default="Asia/Jerusalem", server_default="Asia/Jerusalem"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    @property
    def is_admin(self) -> bool:
        return self.email in settings.ADMIN_EMAILS


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[int]  # unix seconds: compares the same way in Postgres and SQLite


class Invite(Base):
    """A one-time code a member made for a friend. The codes in INVITE_CODES still work too, for the first people."""

    __tablename__ = "invites"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True)
    made_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    used_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
