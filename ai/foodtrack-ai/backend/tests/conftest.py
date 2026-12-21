import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.auth.security import hash_password, login_rate_limiter
from app.config import get_settings
from app.db.models import Base, User
from app.db.session import get_engine, get_session_factory, reset_db_engine
from app.main import create_app


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    monkeypatch.setenv("VISION_PROVIDER", "mock")
    monkeypatch.setenv("SECRET_KEY", "test-secret-key-0123456789")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    monkeypatch.setenv("GOOGLE_SHEETS_ENABLED", "false")

    get_settings.cache_clear()
    login_rate_limiter._attempts.clear()
    reset_db_engine(f"sqlite:///{db_file}")
    Base.metadata.create_all(bind=get_engine())

    with get_session_factory()() as db:
        db.add(
            User(
                username="amma",
                display_name="Amma",
                role="mother",
                preferred_lang="ta",
                password_hash=hash_password("mother-pass-123"),
            )
        )
        db.add(
            User(
                username="admin",
                display_name="Dhilip",
                role="admin",
                preferred_lang="en",
                password_hash=hash_password("admin-pass-123"),
            )
        )
        db.commit()

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()


def make_test_jpeg_bytes(color: tuple[int, int, int] = (200, 120, 60)) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (320, 240), color=color)
    img.save(buf, format="JPEG")
    return buf.getvalue()
