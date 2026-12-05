import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

ALLOWED_ORIGIN = "http://localhost:3000"


@pytest.fixture
def settings() -> Settings:
    # _env_file=None: tests never depend on a developer's local .env file.
    return Settings(_env_file=None, environment="test", cors_origins=[ALLOWED_ORIGIN], rate_limit_per_minute=0)


@pytest.fixture
def client(settings: Settings) -> TestClient:
    return TestClient(create_app(settings))
