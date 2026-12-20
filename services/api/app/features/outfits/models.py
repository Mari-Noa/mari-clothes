from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.infra.db import Base


class Outfit(Base):
    """A saved outfit: a name and the items in it, in the order they were picked."""

    __tablename__ = "outfits"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    # shortcut: item ids as a JSON list, so a deleted item just drops out when the outfit is shown;
    # move to an outfit_items table if outfits ever need queries like "every outfit with these jeans".
    item_ids: Mapped[list[int]] = mapped_column(JSON, default=list)
    favorite: Mapped[bool] = mapped_column(default=False)
    # Where each piece sits when the owner built it by hand: {"<item id>": [x, y, size]}, all 0-1 of the board.
    # Empty for outfits from the idea engine, which the app lays out by slot.
    layout: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class OutfitDislike(Base):
    """An idea its owner tapped 👎 on. Its pairs of pieces count against future ideas."""

    __tablename__ = "outfit_dislikes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    item_ids: Mapped[list[int]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
