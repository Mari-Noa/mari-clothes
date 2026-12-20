import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import settings
from app.features.closet import tasks
from app.infra import db
from app.infra.storage import get_storage
from app.main import create_app


@pytest.fixture
def client(monkeypatch, tmp_path):
    """A fresh database, built by the real migrations, and an empty photo folder for every test."""
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    config = Config("alembic.ini")
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
    # The API and the (eager) photo job both open sessions through db.SessionLocal.
    monkeypatch.setattr(db, "SessionLocal", sessionmaker(engine, expire_on_commit=False))
    monkeypatch.setattr(settings, "PHOTO_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "CUTOUT_MODEL", str(tmp_path / "no-model.onnx"))  # cut-out tests opt in
    monkeypatch.setattr(tasks, "cpu_busy", lambda: False)  # the busy-Pi wait has its own test
    get_storage.cache_clear()
    yield TestClient(create_app())
    get_storage.cache_clear()
