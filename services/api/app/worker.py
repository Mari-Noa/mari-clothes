"""Background jobs. On the Pis the same image runs as a worker pod: celery -A app.worker worker"""

from celery import Celery

from app import settings

celery_app = Celery("mari-clothes", broker=settings.REDIS_URL or "memory://")
celery_app.conf.update(
    task_always_eager=not settings.REDIS_URL,
    task_acks_late=True,  # a job that crashes mid-way is retried, not lost
    worker_prefetch_multiplier=1,
)

# Registers the tasks (photos, morning outfits) and the tables they use.
import app.features.closet.tasks
import app.features.push.tasks
import app.features.users.models  # noqa: F401
