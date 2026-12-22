from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, ForeignKey, String, UniqueConstraint, false, func, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.infra.db import Base


class Section(Base):
    """Tops, Shoes, Jewelry… user_id is empty for the built-in sections everyone gets."""

    __tablename__ = "sections"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    position: Mapped[int] = mapped_column(default=100)


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    section_id: Mapped[int] = mapped_column(ForeignKey("sections.id"))
    name: Mapped[str] = mapped_column(String(100))  # may be empty: the app then shows e.g. "Navy top"
    section: Mapped[Section] = relationship()
    brand: Mapped[str | None] = mapped_column(String(60))
    colors: Mapped[list[str]] = mapped_column(JSON, default=list)
    seasons: Mapped[list[str]] = mapped_column(JSON, default=list)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    warmth: Mapped[str | None] = mapped_column(String(10))  # light, medium or warm; empty = not given
    pattern: Mapped[str | None] = mapped_column(String(10))  # stripes, animal…; empty = plain
    # False for suede shoes, a long light dress…: outfits leave it home when rain is likely.
    rain_ok: Mapped[bool] = mapped_column(default=True, server_default=true())
    # none → processing → ready (or failed). The photo files are <user>/<item>-full.jpg and -thumb.jpg.
    photo_status: Mapped[str] = mapped_column(String(12), default="none")
    photo_bytes: Mapped[int] = mapped_column(default=0)
    cutout_bytes: Mapped[int] = mapped_column(default=0, server_default="0")  # the cut-out and its outline
    # The see-through version, <user>/<item>-cutout.webp: none, or wanted → processing → ready (or failed).
    cutout_status: Mapped[str] = mapped_column(String(12), default="none", server_default="none")
    # Goes up with every new cut-out, so its address changes and apps don't show a cached old one.
    cutout_version: Mapped[int] = mapped_column(default=0, server_default="0")
    # From "Many photos": stays out of the closet and outfits until its owner fills in every detail.
    draft: Mapped[bool] = mapped_column(default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Wear(Base):
    """One row per item per day it was worn."""

    __tablename__ = "wears"
    __table_args__ = (UniqueConstraint("item_id", "worn_on"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id", ondelete="CASCADE"), index=True)
    worn_on: Mapped[date] = mapped_column(Date)
