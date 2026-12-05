from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.conftest import ALLOWED_ORIGIN

HEALTH = "/api/v1/health"
VALIDATE = "/api/v1/datasets/validate"

EXPECTED_HEADERS = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
}


def assert_security_headers(response) -> None:
    for name, value in EXPECTED_HEADERS.items():
        assert response.headers.get(name) == value, name


def test_headers_on_success(client: TestClient) -> None:
    response = client.get(HEALTH)
    assert response.status_code == 200
    assert_security_headers(response)


def test_headers_on_error(client: TestClient) -> None:
    response = client.get("/api/v1/nope")
    assert response.status_code == 404
    assert_security_headers(response)


def test_headers_on_unexpected_error(settings: Settings) -> None:
    app = create_app(settings)

    @app.get("/api/v1/boom")
    def boom() -> None:
        raise RuntimeError("secret detail")

    response = TestClient(app, raise_server_exceptions=False).get("/api/v1/boom")
    assert response.status_code == 500
    assert "secret detail" not in response.text
    assert_security_headers(response)


def test_datasets_answers_are_not_cached(client: TestClient) -> None:
    response = client.post(VALIDATE, data={"x": "1"})
    assert response.status_code >= 400
    assert response.headers.get("cache-control") == "no-store"
    assert_security_headers(response)


def test_health_is_not_marked_no_store(client: TestClient) -> None:
    assert client.get(HEALTH).headers.get("cache-control") != "no-store"
