from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.features.friends.models import Friendship
from app.features.users.models import User


class FriendRepository:
    def __init__(self, db: Session):
        self.db = db

    def of(self, user_id: int) -> list[tuple[Friendship, User]]:
        """Every request this user sent or got, with the other person."""
        other = or_(
            and_(Friendship.from_id == user_id, User.id == Friendship.to_id),
            and_(Friendship.to_id == user_id, User.id == Friendship.from_id),
        )
        rows = self.db.execute(select(Friendship, User).join(User, other).order_by(User.name))
        return [(f, u) for f, u in rows]

    def between(self, a: int, b: int) -> Friendship | None:
        return self.db.scalar(
            select(Friendship).where(
                or_(
                    and_(Friendship.from_id == a, Friendship.to_id == b),
                    and_(Friendship.from_id == b, Friendship.to_id == a),
                )
            )
        )

    def get(self, friendship_id: int) -> Friendship | None:
        return self.db.get(Friendship, friendship_id)

    def user_by_email(self, email: str) -> User | None:
        return self.db.scalar(select(User).where(User.email == email))

    def user(self, user_id: int) -> User | None:
        return self.db.get(User, user_id)

    def add(self, friendship: Friendship) -> None:
        self.db.add(friendship)
        self.db.flush()

    def delete(self, friendship: Friendship) -> None:
        self.db.delete(friendship)

    def commit(self) -> None:
        self.db.commit()
