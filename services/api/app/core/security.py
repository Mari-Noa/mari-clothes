import hashlib
import secrets
import time

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError

from app import settings

# OWASP's Argon2id minimum (19 MiB, 2 passes): strong, and small enough for an API pod with 256 MiB.
_hasher = PasswordHasher(memory_cost=19456, time_cost=2, parallelism=1)
# Checked when the email is unknown, so a wrong email takes as long as a wrong password.
_DUMMY_HASH = _hasher.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except VerificationError:
        return False


def make_access_token(user_id: int) -> str:
    exp = int(time.time()) + settings.ACCESS_TOKEN_MINUTES * 60
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings.JWT_SECRET, algorithm="HS256")


def read_access_token(token: str) -> int | None:
    try:
        return int(jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def new_refresh_token() -> tuple[str, str]:
    """A random token for the client, and its hash for the database (a stolen DB can't log anyone in)."""
    token = secrets.token_urlsafe(32)
    return token, hash_refresh_token(token)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
