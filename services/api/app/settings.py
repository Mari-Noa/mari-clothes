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

# Task queue. Without REDIS_URL (local dev, tests) jobs run right away inside the request.
REDIS_URL = os.getenv("REDIS_URL", "")

# Photos go to Garage (S3) on the Pis, and to a local folder in dev and tests.
S3_ENDPOINT = os.getenv("S3_ENDPOINT", "")
S3_ACCESS_KEY = os.getenv("S3_ACCESS_KEY", "")
S3_SECRET_KEY = os.getenv("S3_SECRET_KEY", "")
S3_BUCKET = os.getenv("S3_BUCKET", "photos")
PHOTO_DIR = os.getenv("PHOTO_DIR", "./photos")

# The background-removal model file; the Docker image downloads it. Missing file = photos keep their background.
CUTOUT_MODEL = os.getenv("CUTOUT_MODEL", "./models/silueta.onnx")
# Accounts that see the admin panel. Comma-separated emails, from the mari-clothes-secrets Secret on the Pis.
ADMIN_EMAILS = {e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()}
# VictoriaMetrics, for disk space and Pi health on the admin panel. Empty = that part is left out.
METRICS_URL = os.getenv("METRICS_URL", "")

# Web push (morning outfit). Make the pair with: python -m app.features.push.keys. Empty = notifications off.
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:noreply@mari-clothes.app")  # push services want a contact

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # nginx allows 10 MB too
# How many photos one person can keep, so nobody fills the Pis' disk. Change it with the MAX_PHOTOS_PER_USER env var.
MAX_PHOTOS_PER_USER = int(os.getenv("MAX_PHOTOS_PER_USER", "500"))
