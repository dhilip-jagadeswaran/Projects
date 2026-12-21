from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.db.models import Meal, ensure_utc, utcnow
from app.meals.analytics import compute_meal_totals, get_app_zone

SHEET_HEADERS = [
    "meal_id",
    "recorded_at_local",
    "user",
    "meal_category",
    "items_summary",
    "protein_g",
    "carbs_g",
    "fat_g",
    "fibre_g",
    "fruit_servings",
    "vegetable_servings",
    "ai_status",
    "user_notes",
    "updated_at",
]


def _get_sheets_service() -> Any:
    settings = get_settings()
    if not settings.google_sheets_enabled:
        return None
    if not settings.google_sheets_spreadsheet_id or not settings.google_service_account_file.is_file():
        return None

    import json
    from google.oauth2 import service_account
    from google.oauth2.credentials import Credentials as OAuthCredentials
    from googleapiclient.discovery import build

    cred_data = json.loads(settings.google_service_account_file.read_text(encoding="utf-8"))
    scopes = ["https://www.googleapis.com/auth/spreadsheets"]

    if cred_data.get("type") == "authorized_user" or (
        "refresh_token" in cred_data and "client_id" in cred_data
    ):
        cred_data.setdefault("token_uri", "https://oauth2.googleapis.com/token")
        creds = OAuthCredentials.from_authorized_user_info(cred_data, scopes=scopes)
    else:
        creds = service_account.Credentials.from_service_account_info(cred_data, scopes=scopes)

    return build("sheets", "v4", credentials=creds, cache_discovery=False)


def _format_meal_row(meal: Meal) -> list[Any]:
    tz = get_app_zone()
    local_recorded = ensure_utc(meal.recorded_at).astimezone(tz).strftime("%Y-%m-%d %H:%M")
    local_updated = ensure_utc(meal.updated_at).astimezone(tz).strftime("%Y-%m-%d %H:%M")
    totals = compute_meal_totals(meal)
    items_summary = "; ".join(
        f"{item.name_en} ({item.portion_text or 'est.'})" for item in meal.items
    )
    return [
        meal.id,
        local_recorded,
        meal.user.display_name if meal.user else meal.user_id,
        meal.meal_category,
        items_summary,
        totals["protein_g"],
        totals["carbs_g"],
        totals["fat_g"],
        totals["fibre_g"],
        totals["fruit_servings"],
        totals["vegetable_servings"],
        meal.ai_status,
        meal.user_notes,
        local_updated,
    ]


def _ensure_worksheet_exists(service: Any, spreadsheet_id: str, sheet_name: str) -> None:
    meta = (
        service.spreadsheets()
        .get(spreadsheetId=spreadsheet_id, fields="sheets.properties.title")
        .execute()
    )
    existing_titles = {
        s.get("properties", {}).get("title") for s in meta.get("sheets", [])
    }
    if sheet_name not in existing_titles:
        service.spreadsheets().batchUpdate(
            spreadsheetId=spreadsheet_id,
            body={"requests": [{"addSheet": {"properties": {"title": sheet_name}}}]},
        ).execute()


def _ensure_headers(service: Any, spreadsheet_id: str, sheet_name: str) -> list[str]:
    _ensure_worksheet_exists(service, spreadsheet_id, sheet_name)
    result = (
        service.spreadsheets()
        .values()
        .get(spreadsheetId=spreadsheet_id, range=f"{sheet_name}!A:A")
        .execute()
    )
    col_a = [row[0] if row else "" for row in result.get("values", [])]
    if not col_a:
        service.spreadsheets().values().update(
            spreadsheetId=spreadsheet_id,
            range=f"{sheet_name}!A1:N1",
            valueInputOption="USER_ENTERED",
            body={"values": [SHEET_HEADERS]},
        ).execute()
        return ["meal_id"]
    return col_a


def sync_meal_to_sheets(db: Session, meal: Meal) -> bool:
    """Upsert a single meal row into Google Sheets. PostgreSQL remains source of truth."""
    settings = get_settings()
    if not settings.google_sheets_enabled:
        return False

    try:
        service = _get_sheets_service()
        if service is None:
            meal.sheets_sync_error = "Google Sheets credentials or spreadsheet ID not configured."
            db.commit()
            return False

        sheet_name = settings.google_sheets_worksheet_name
        spreadsheet_id = settings.google_sheets_spreadsheet_id
        col_a = _ensure_headers(service, spreadsheet_id, sheet_name)
        row_values = _format_meal_row(meal)

        if meal.id in col_a:
            row_num = col_a.index(meal.id) + 1
            service.spreadsheets().values().update(
                spreadsheetId=spreadsheet_id,
                range=f"{sheet_name}!A{row_num}:N{row_num}",
                valueInputOption="USER_ENTERED",
                body={"values": [row_values]},
            ).execute()
        else:
            service.spreadsheets().values().append(
                spreadsheetId=spreadsheet_id,
                range=f"{sheet_name}!A:N",
                valueInputOption="USER_ENTERED",
                insertDataOption="INSERT_ROWS",
                body={"values": [row_values]},
            ).execute()

        meal.sheets_synced_at = utcnow()
        meal.sheets_sync_error = None
        db.commit()
        return True
    except Exception as exc:
        meal.sheets_sync_error = str(exc)[:500]
        db.commit()
        return False


def sync_all_pending_to_sheets(db: Session) -> dict[str, Any]:
    """Sync all unsynced or modified meals to Google Sheets (admin action)."""
    settings = get_settings()
    if not settings.google_sheets_enabled:
        return {"enabled": False, "synced": 0, "failed": 0, "message": "Google Sheets sync is disabled."}

    meals = list(
        db.scalars(
            select(Meal)
            .options(selectinload(Meal.items), selectinload(Meal.user))
            .order_by(Meal.recorded_at.asc())
        )
    )
    synced = 0
    failed = 0
    for meal in meals:
        needs_sync = (
            meal.sheets_synced_at is None
            or ensure_utc(meal.updated_at) > ensure_utc(meal.sheets_synced_at)
            or meal.sheets_sync_error is not None
        )
        if not needs_sync:
            continue
        if sync_meal_to_sheets(db, meal):
            synced += 1
        else:
            failed += 1

    return {"enabled": True, "synced": synced, "failed": failed}


def delete_meal_from_sheets(meal_id: str) -> None:
    """Best-effort removal of a deleted meal row from Google Sheets."""
    settings = get_settings()
    if not settings.google_sheets_enabled:
        return
    try:
        service = _get_sheets_service()
        if service is None:
            return
        sheet_name = settings.google_sheets_worksheet_name
        spreadsheet_id = settings.google_sheets_spreadsheet_id
        meta = (
            service.spreadsheets()
            .get(spreadsheetId=spreadsheet_id, fields="sheets.properties(sheetId,title)")
            .execute()
        )
        sheet_id = next(
            (
                s["properties"]["sheetId"]
                for s in meta.get("sheets", [])
                if s.get("properties", {}).get("title") == sheet_name
            ),
            None,
        )
        if sheet_id is None:
            return
        col_a_res = (
            service.spreadsheets()
            .values()
            .get(spreadsheetId=spreadsheet_id, range=f"{sheet_name}!A:A")
            .execute()
        )
        col_a = [row[0] if row else "" for row in col_a_res.get("values", [])]
        if meal_id not in col_a:
            return
        row_index = col_a.index(meal_id)  # 0-based for deleteDimension
        service.spreadsheets().batchUpdate(
            spreadsheetId=spreadsheet_id,
            body={
                "requests": [
                    {
                        "deleteDimension": {
                            "range": {
                                "sheetId": sheet_id,
                                "dimension": "ROWS",
                                "startIndex": row_index,
                                "endIndex": row_index + 1,
                            }
                        }
                    }
                ]
            },
        ).execute()
    except Exception:
        return
