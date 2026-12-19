from datetime import datetime, timezone
import json
from pathlib import Path

from app.config import get_settings
from app.db.models import Meal, MealItem, User
from app.integrations.sheets_sync import _ensure_headers, _format_meal_row, _get_sheets_service


class _FakeExec:
    def __init__(self, payload):
        self._payload = payload

    def execute(self):
        return self._payload


class _FakeValuesApi:
    def __init__(self):
        self.updated = []

    def get(self, **kwargs):
        return _FakeExec({"values": []})

    def update(self, **kwargs):
        self.updated.append(kwargs)
        return _FakeExec({})


class _FakeSpreadsheetsApi:
    def __init__(self, titles):
        self.titles = titles
        self.batch_calls = []
        self._values = _FakeValuesApi()

    def get(self, **kwargs):
        return _FakeExec({"sheets": [{"properties": {"title": t}} for t in self.titles]})

    def batchUpdate(self, **kwargs):
        self.batch_calls.append(kwargs)
        return _FakeExec({})

    def values(self):
        return self._values


class _FakeService:
    def __init__(self, titles):
        self.api = _FakeSpreadsheetsApi(titles)

    def spreadsheets(self):
        return self.api


def test_ensure_headers_creates_missing_worksheet_and_headers():
    svc = _FakeService(["Sheet1"])
    col_a = _ensure_headers(svc, "sheet-id", "Meals")
    assert col_a == ["meal_id"]
    assert len(svc.api.batch_calls) == 1
    assert svc.api._values.updated[0]["range"] == "Meals!A1:N1"


def test_get_sheets_service_supports_authorized_user_oauth(tmp_path: Path, monkeypatch):
    cred_file = tmp_path / "oauth.json"
    cred_file.write_text(
        json.dumps(
            {
                "type": "authorized_user",
                "client_id": "cid",
                "client_secret": "csec",
                "refresh_token": "rtok",
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("GOOGLE_SHEETS_ENABLED", "true")
    monkeypatch.setenv("GOOGLE_SHEETS_SPREADSHEET_ID", "sheet-123")
    monkeypatch.setenv("GOOGLE_SERVICE_ACCOUNT_FILE", str(cred_file))
    get_settings.cache_clear()

    captured = {}

    def _fake_build(api, version, credentials=None, cache_discovery=False):
        captured["token_uri"] = credentials.token_uri
        captured["refresh_token"] = credentials.refresh_token
        return "fake-service"

    monkeypatch.setattr("googleapiclient.discovery.build", _fake_build)
    svc = _get_sheets_service()
    assert svc == "fake-service"
    assert captured["refresh_token"] == "rtok"
    assert captured["token_uri"] == "https://oauth2.googleapis.com/token"
    get_settings.cache_clear()


def test_format_meal_row_contains_local_timestamp_and_totals():
    user = User(id="u1", username="amma", display_name="Amma", role="mother", password_hash="x")
    meal = Meal(
        id="m1",
        user_id="u1",
        user=user,
        recorded_at=datetime(2026, 12, 15, 3, 0, tzinfo=timezone.utc),  # 08:30 IST
        meal_category="breakfast",
        photo_path="2026/12/a.jpg",
        user_notes="Warm idli",
        ai_status="analyzed",
        updated_at=datetime(2026, 12, 15, 3, 5, tzinfo=timezone.utc),
        items=[
            MealItem(
                sort_order=0,
                name_en="Idli",
                portion_text="2 pcs",
                protein_g=4.5,
                carbs_g=24.0,
                fat_g=0.6,
                fibre_g=1.2,
                fruit_servings=0.0,
                vegetable_servings=0.0,
            )
        ],
    )
    row = _format_meal_row(meal)
    assert row[0] == "m1"
    assert row[1] == "2026-12-15 08:30"
    assert row[2] == "Amma"
    assert row[3] == "breakfast"
    assert "Idli (2 pcs)" in row[4]
    assert row[5] == 4.5
