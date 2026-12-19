import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.infra.db import Base, get_db
from app.main import create_app


@pytest.fixture
def client():
    """A fresh, empty in-memory database for every test."""
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(engine, expire_on_commit=False)

    def test_db():
        with session_factory() as session:
            yield session

    app = create_app()
    app.dependency_overrides[get_db] = test_db
    return TestClient(app)
