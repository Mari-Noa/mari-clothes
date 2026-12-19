import os

# Local dev and tests use a SQLite file; on the Pis these come from the mari-clothes-secrets Secret.
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./dev.db")
_local = DATABASE_URL.startswith("sqlite")

JWT_SECRET = os.getenv("JWT_SECRET") or ("dev-only-secret-not-for-production" if _local else "")
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET must be set when using a real database")

# shortcut: shared invite codes from an env var; move to an invites table if friends should invite friends.
INVITE_CODES = {c.strip() for c in os.getenv("INVITE_CODES", "dev" if _local else "").split(",") if c.strip()}

ACCESS_TOKEN_MINUTES = 15
REFRESH_TOKEN_DAYS = 30
