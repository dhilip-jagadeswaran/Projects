from datetime import date, datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.auth.dependencies import get_current_user, require_admin
from app.config import get_settings
from app.db.models import MEAL_CATEGORIES, Meal, MealItem, User, ensure_utc, utcnow
from app.db.session import get_db, get_session_factory
from app.integrations.pdf_report import build_monthly_pdf
from app.integrations.sheets_sync import (
    delete_meal_from_sheets,
    sync_all_pending_to_sheets,
    sync_meal_to_sheets,
)
from app.meals.analytics import (
    _local_day_bounds_utc,
    _local_month_bounds_utc,
    compute_meal_totals,
    get_app_zone,
    get_daily_analytics,
    get_monthly_analytics,
    get_weekly_analytics,
)
from app.meals.schemas import MealItemOut, MealOut, MealTotalsOut, MealUpdateRequest
from app.meals.storage import delete_photo_file, resolve_photo_path, save_uploaded_photo
from app.vision.provider import VisionProviderError, get_vision_provider

router = APIRouter(prefix="/api", tags=["meals"])


def _serialize_meal(meal: Meal) -> MealOut:
    totals = compute_meal_totals(meal)
    return MealOut(
        id=meal.id,
        user_id=meal.user_id,
        recorded_at=ensure_utc(meal.recorded_at),
        meal_category=meal.meal_category,
        photo_url=f"/api/meals/{meal.id}/photo",
        user_notes=meal.user_notes,
        ai_status=meal.ai_status,
        ai_model=meal.ai_model,
        ai_disclaimer=meal.ai_disclaimer,
        ai_error=meal.ai_error,
        sheets_synced_at=ensure_utc(meal.sheets_synced_at),
        sheets_sync_error=meal.sheets_sync_error,
        created_at=ensure_utc(meal.created_at),
        updated_at=ensure_utc(meal.updated_at),
        items=[MealItemOut.model_validate(item) for item in meal.items],
        totals=MealTotalsOut(**totals),
    )


def _get_meal_or_404(db: Session, meal_id: str, user: User) -> Meal:
    meal = db.scalar(
        select(Meal)
        .options(selectinload(Meal.items), selectinload(Meal.user))
        .where(Meal.id == meal_id)
    )
    if meal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meal not found")
    if user.role != "admin" and meal.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    return meal


def _sync_meal_background(meal_id: str) -> None:
    settings = get_settings()
    if not settings.google_sheets_enabled:
        return
    with get_session_factory()() as db:
        meal = db.scalar(
            select(Meal)
            .options(selectinload(Meal.items), selectinload(Meal.user))
            .where(Meal.id == meal_id)
        )
        if meal is not None:
            sync_meal_to_sheets(db, meal)


def _apply_vision_to_meal(meal: Meal, meal_category: str, user_notes: str) -> None:
    photo_abs = resolve_photo_path(meal.photo_path)
    provider = get_vision_provider()
    meal.ai_model = provider.model_name
    try:
        analysis = provider.analyze_image(photo_abs, meal_category=meal_category, user_notes=user_notes)
        meal.ai_model = provider.model_name
        meal.ai_status = "analyzed"
        meal.ai_error = None
        meal.ai_disclaimer = analysis.disclaimer
        meal.ai_raw_json = analysis.model_dump()
        meal.items.clear()
        for idx, item in enumerate(analysis.items):
            meal.items.append(
                MealItem(
                    sort_order=idx,
                    name_en=item.name_en,
                    name_ta=item.name_ta,
                    is_mixed_dish=item.is_mixed_dish,
                    observed_components=item.observed_components,
                    portion_text=item.portion_text,
                    portion_uncertainty=item.portion_uncertainty,
                    confidence=item.confidence,
                    is_uncertain=item.is_uncertain,
                    uncertainty_reason=item.uncertainty_reason,
                    categories=item.categories,
                    protein_g=item.protein_g,
                    carbs_g=item.carbs_g,
                    fat_g=item.fat_g,
                    fibre_g=item.fibre_g,
                    fruit_servings=item.fruit_servings,
                    vegetable_servings=item.vegetable_servings,
                    is_user_corrected=False,
                )
            )
    except VisionProviderError as exc:
        meal.ai_status = "failed"
        meal.ai_error = str(exc)[:500]


def _parse_recorded_at(raw_value: str | None) -> datetime:
    if not raw_value:
        return utcnow()
    try:
        parsed = datetime.fromisoformat(raw_value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid recorded_at timestamp format; expected ISO-8601",
        ) from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=get_app_zone())
    return parsed.astimezone(timezone.utc)


def _parse_month(month_str: str | None) -> tuple[int, int]:
    if not month_str:
        now_local = datetime.now(get_app_zone())
        return now_local.year, now_local.month
    try:
        year_s, month_s = month_str.split("-", 1)
        year = int(year_s)
        month = int(month_s)
        if not (2000 <= year <= 2100 and 1 <= month <= 12):
            raise ValueError
        return year, month
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid month format; expected YYYY-MM",
        ) from exc


def _scoped_user_id(current_user: User, requested_user_id: str | None) -> str | None:
    if current_user.role == "admin":
        return requested_user_id
    return current_user.id


@router.post("/meals/analyze-upload", response_model=MealOut, status_code=status.HTTP_201_CREATED)
async def upload_and_analyze_meal(
    background_tasks: BackgroundTasks,
    photo: UploadFile = File(...),
    meal_category: str = Form(...),
    user_notes: str = Form(default=""),
    recorded_at: str | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealOut:
    """Upload a food photograph, run AI vision analysis, and save the meal."""
    if meal_category not in MEAL_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid meal_category. Must be one of {MEAL_CATEGORIES}",
        )

    recorded_utc = _parse_recorded_at(recorded_at)
    raw_bytes = await photo.read()
    rel_photo_path = save_uploaded_photo(raw_bytes, recorded_at=recorded_utc)

    meal = Meal(
        user_id=user.id,
        recorded_at=recorded_utc,
        meal_category=meal_category,
        photo_path=rel_photo_path,
        user_notes=user_notes.strip(),
        ai_status="pending",
    )
    db.add(meal)
    db.flush()

    _apply_vision_to_meal(meal, meal_category=meal_category, user_notes=meal.user_notes)
    db.commit()
    db.refresh(meal)
    meal = _get_meal_or_404(db, meal.id, user)
    background_tasks.add_task(_sync_meal_background, meal.id)
    return _serialize_meal(meal)


@router.get("/meals", response_model=list[MealOut])
def list_meals(
    date_filter: date | None = Query(default=None, alias="date"),
    month_filter: str | None = Query(default=None, alias="month"),
    meal_category: str | None = Query(default=None),
    user_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MealOut]:
    """List meals scoped by role and optional date, month, or category filters."""
    stmt = select(Meal).options(selectinload(Meal.items)).order_by(Meal.recorded_at.desc())

    target_user_id = _scoped_user_id(user, user_id)
    if target_user_id:
        stmt = stmt.where(Meal.user_id == target_user_id)

    tz = get_app_zone()
    if date_filter is not None:
        start_utc, end_utc = _local_day_bounds_utc(date_filter, tz)
        stmt = stmt.where(Meal.recorded_at >= start_utc, Meal.recorded_at < end_utc)
    elif month_filter is not None:
        year, month = _parse_month(month_filter)
        start_utc, end_utc, _ = _local_month_bounds_utc(year, month, tz)
        stmt = stmt.where(Meal.recorded_at >= start_utc, Meal.recorded_at < end_utc)

    if meal_category:
        if meal_category not in MEAL_CATEGORIES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid meal_category")
        stmt = stmt.where(Meal.meal_category == meal_category)

    meals = list(db.scalars(stmt.offset(offset).limit(limit)))
    return [_serialize_meal(m) for m in meals]


@router.get("/meals/{meal_id}", response_model=MealOut)
def get_meal(
    meal_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealOut:
    meal = _get_meal_or_404(db, meal_id, user)
    return _serialize_meal(meal)


@router.get("/meals/{meal_id}/photo")
def get_meal_photo(
    meal_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Serve the private meal photograph only to authenticated owner or admin."""
    meal = _get_meal_or_404(db, meal_id, user)
    photo_abs = resolve_photo_path(meal.photo_path)
    return FileResponse(
        photo_abs,
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.put("/meals/{meal_id}", response_model=MealOut)
def update_meal(
    meal_id: str,
    payload: MealUpdateRequest,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealOut:
    """Update meal metadata and/or apply user corrections to identified food items."""
    meal = _get_meal_or_404(db, meal_id, user)

    if payload.meal_category is not None:
        meal.meal_category = payload.meal_category
    if payload.recorded_at is not None:
        rec = payload.recorded_at
        if rec.tzinfo is None:
            rec = rec.replace(tzinfo=get_app_zone())
        meal.recorded_at = rec.astimezone(timezone.utc)
    if payload.user_notes is not None:
        meal.user_notes = payload.user_notes.strip()

    if payload.items is not None:
        meal.items.clear()
        db.flush()
        for idx, item_in in enumerate(payload.items):
            meal.items.append(
                MealItem(
                    sort_order=idx,
                    name_en=item_in.name_en.strip(),
                    name_ta=item_in.name_ta.strip(),
                    is_mixed_dish=item_in.is_mixed_dish,
                    observed_components=item_in.observed_components,
                    portion_text=item_in.portion_text.strip(),
                    portion_uncertainty=item_in.portion_uncertainty,
                    confidence=item_in.confidence,
                    is_uncertain=item_in.is_uncertain,
                    uncertainty_reason=item_in.uncertainty_reason.strip(),
                    categories=item_in.categories,
                    protein_g=item_in.protein_g,
                    carbs_g=item_in.carbs_g,
                    fat_g=item_in.fat_g,
                    fibre_g=item_in.fibre_g,
                    fruit_servings=item_in.fruit_servings,
                    vegetable_servings=item_in.vegetable_servings,
                    is_user_corrected=item_in.is_user_corrected,
                )
            )
        meal.ai_status = "corrected"

    meal.updated_at = utcnow()
    db.commit()
    meal = _get_meal_or_404(db, meal.id, user)
    background_tasks.add_task(_sync_meal_background, meal.id)
    return _serialize_meal(meal)


@router.post("/meals/{meal_id}/reanalyze", response_model=MealOut)
def reanalyze_meal(
    meal_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealOut:
    """Re-run AI vision analysis on an existing meal photo."""
    meal = _get_meal_or_404(db, meal_id, user)
    _apply_vision_to_meal(meal, meal_category=meal.meal_category, user_notes=meal.user_notes)
    meal.updated_at = utcnow()
    db.commit()
    meal = _get_meal_or_404(db, meal.id, user)
    background_tasks.add_task(_sync_meal_background, meal.id)
    return _serialize_meal(meal)


@router.delete("/meals/{meal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal(
    meal_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete a meal record and its stored photograph."""
    meal = _get_meal_or_404(db, meal_id, user)
    photo_rel = meal.photo_path
    db.delete(meal)
    db.commit()
    delete_photo_file(photo_rel)
    background_tasks.add_task(delete_meal_from_sheets, meal_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/analytics/daily")
def daily_analytics(
    target_date: date | None = Query(default=None, alias="date"),
    user_id: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    day = target_date or datetime.now(get_app_zone()).date()
    return get_daily_analytics(db, day, user_id=_scoped_user_id(user, user_id))


@router.get("/analytics/weekly")
def weekly_analytics(
    end_date: date | None = Query(default=None),
    user_id: str | None = Query(default=None),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    end = end_date or datetime.now(get_app_zone()).date()
    return get_weekly_analytics(db, end, user_id=user_id)


@router.get("/analytics/monthly")
def monthly_analytics(
    month: str | None = Query(default=None),
    user_id: str | None = Query(default=None),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    year, month_num = _parse_month(month)
    return get_monthly_analytics(db, year, month_num, user_id=user_id)


@router.get("/reports/monthly.pdf")
def download_monthly_pdf(
    month: str | None = Query(default=None),
    user_id: str | None = Query(default=None),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    """Generate and return a downloadable monthly PDF nutrition report (admin only)."""
    year, month_num = _parse_month(month)
    report_data = get_monthly_analytics(db, year, month_num, user_id=user_id)
    pdf_bytes = build_monthly_pdf(report_data)
    filename = f"foodtrack-report-{year:04d}-{month_num:02d}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/integrations/sheets/status")
def sheets_status(_: User = Depends(require_admin)) -> dict:
    settings = get_settings()
    return {
        "enabled": settings.google_sheets_enabled,
        "spreadsheet_id": settings.google_sheets_spreadsheet_id,
        "worksheet_name": settings.google_sheets_worksheet_name,
        "credentials_file_present": settings.google_service_account_file.is_file(),
    }


@router.post("/integrations/sheets/sync")
def trigger_sheets_sync(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Manually synchronize all pending/updated meals to Google Sheets (admin only)."""
    return sync_all_pending_to_sheets(db)
