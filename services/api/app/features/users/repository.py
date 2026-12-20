from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.features.users.models import Invite, RefreshToken, User


class UserRepository:
    """The only place that knows how users and their tokens are stored."""

    def __init__(self, db: Session):
        self.db = db

    def get(self, user_id: int) -> User | None:
        return self.db.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        return self.db.scalar(select(User).where(User.email == email))

    def add(self, user: User) -> User:
        self.db.add(user)
        self.db.flush()  # assigns user.id
        return user

    def add_refresh_token(self, user_id: int, token_hash: str, expires_at: int) -> None:
        self.db.add(RefreshToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at))

    def take_refresh_token(self, token_hash: str) -> RefreshToken | None:
        """Find a refresh token and delete it, so each one works only once."""
        token = self.db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        if token:
            self.db.delete(token)
        return token

    def delete_expired_tokens(self, user_id: int, now: int) -> None:
        self.db.execute(
            delete(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.expires_at < now)
        )

    def invites(self, user_id: int) -> list[Invite]:
        return list(
            self.db.scalars(select(Invite).where(Invite.made_by == user_id).order_by(Invite.id.desc()))
        )

    def unused_invite(self, code: str) -> Invite | None:
        return self.db.scalar(select(Invite).where(Invite.code == code, Invite.used_by.is_(None)))

    def add_invite(self, invite: Invite) -> Invite:
        self.db.add(invite)
        self.db.flush()
        return invite

    def commit(self) -> None:
        self.db.commit()
