import secrets
import time

from app import settings
from app.core import security
from app.features.users.models import Invite, User
from app.features.users.repository import UserRepository
from app.features.users.schemas import InviteOut, LoginIn, ProfileIn, SignupIn, Tokens

MAX_OPEN_INVITES = 5  # unused codes per person, so nobody can mint codes in bulk


class AuthError(Exception):
    def __init__(self, status: int, detail: str):
        self.status, self.detail = status, detail


class UserService:
    """Sign up, log in, tokens and profile rules. Knows nothing about HTTP or SQL."""

    def __init__(self, repo: UserRepository):
        self.repo = repo

    def signup(self, data: SignupIn) -> Tokens:
        code = data.invite_code.strip()
        invite = None if code in settings.INVITE_CODES else self.repo.unused_invite(code.upper())
        if code not in settings.INVITE_CODES and not invite:
            raise AuthError(403, "That invite code is not valid")
        email = data.email.lower()
        if self.repo.get_by_email(email):
            raise AuthError(409, "An account with this email already exists")
        user = self.repo.add(
            User(email=email, password_hash=security.hash_password(data.password), name=data.name.strip())
        )
        if invite:
            invite.used_by = user.id  # one code, one friend
        return self._issue_tokens(user.id)

    def login(self, data: LoginIn) -> Tokens:
        user = self.repo.get_by_email(data.email.lower())
        if not security.verify_password(user.password_hash if user else None, data.password):
            raise AuthError(401, "Wrong email or password")
        return self._issue_tokens(user.id)

    def refresh(self, refresh_token: str) -> Tokens:
        token = self.repo.take_refresh_token(security.hash_refresh_token(refresh_token))
        if not token or token.expires_at < time.time():
            self.repo.commit()
            raise AuthError(401, "Please log in again")
        return self._issue_tokens(token.user_id)

    def logout(self, refresh_token: str) -> None:
        self.repo.take_refresh_token(security.hash_refresh_token(refresh_token))
        self.repo.commit()

    def invites(self, user: User) -> list[InviteOut]:
        return [InviteOut(code=i.code, used=i.used_by is not None) for i in self.repo.invites(user.id)]

    def make_invite(self, user: User) -> InviteOut:
        if sum(not i.used for i in self.invites(user)) >= MAX_OPEN_INVITES:
            raise AuthError(409, f"You have {MAX_OPEN_INVITES} unused codes, share those first")
        # No 0/O or 1/I, so a code read out loud or typed from a screenshot comes out right.
        code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(8))
        self.repo.add_invite(Invite(code=code, made_by=user.id))
        self.repo.commit()
        return InviteOut(code=code, used=False)

    def update_profile(self, user: User, data: ProfileIn) -> User:
        for field, value in data.model_dump(exclude_unset=True).items():
            if field in ("name", "photo_mode", "vibe_cards", "weekday_style") and value is None:
                continue  # these can't be removed, only changed
            setattr(user, field, value.strip() if isinstance(value, str) else value)
        self.repo.commit()
        return user

    def _issue_tokens(self, user_id: int) -> Tokens:
        now = int(time.time())
        self.repo.delete_expired_tokens(user_id, now)
        refresh, refresh_hash = security.new_refresh_token()
        self.repo.add_refresh_token(user_id, refresh_hash, now + settings.REFRESH_TOKEN_DAYS * 86400)
        self.repo.commit()
        return Tokens(access_token=security.make_access_token(user_id), refresh_token=refresh)
