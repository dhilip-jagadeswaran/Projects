from calendar import monthrange
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.db.models import MEAL_CATEGORIES, NUTRITION_CATEGORIES, Meal, ensure_utc

MAIN_MEAL_SLOTS = ("breakfast", "lunch", "dinner")


def get_app_zone() -> ZoneInfo:
    return ZoneInfo(get_settings().app_timezone)


def _local_day_bounds_utc(day: date, tz: ZoneInfo) -> tuple[datetime, datetime]:
    start_local = datetime.combine(day, time.min, tzinfo=tz)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)


def _local_month_bounds_utc(year: int, month: int, tz: ZoneInfo) -> tuple[datetime, datetime, int]:
    days_in_month = monthrange(year, month)[1]
    start_local = datetime(year, month, 1, 0, 0, 0, tzinfo=tz)
    if month == 12:
        end_local = datetime(year + 1, 1, 1, 0, 0, 0, tzinfo=tz)
    else:
        end_local = datetime(year, month + 1, 1, 0, 0, 0, tzinfo=tz)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc), days_in_month


def compute_meal_totals(meal: Meal) -> dict:
    """Aggregate numeric nutrition estimates for one meal."""
    protein = 0.0
    carbs = 0.0
    fat = 0.0
    fibre = 0.0
    fruit = 0.0
    veg = 0.0
    missing_count = 0

    for item in meal.items:
        if item.protein_g is None or item.carbs_g is None or item.fat_g is None or item.fibre_g is None:
            missing_count += 1
        protein += item.protein_g or 0.0
        carbs += item.carbs_g or 0.0
        fat += item.fat_g or 0.0
        fibre += item.fibre_g or 0.0
        fruit += item.fruit_servings or 0.0
        veg += item.vegetable_servings or 0.0

    return {
        "protein_g": round(protein, 1),
        "carbs_g": round(carbs, 1),
        "fat_g": round(fat, 1),
        "fibre_g": round(fibre, 1),
        "fruit_servings": round(fruit, 1),
        "vegetable_servings": round(veg, 1),
        "items_with_missing_nutrition": missing_count,
    }


def _fetch_meals_in_range(
    db: Session,
    start_utc: datetime,
    end_utc: datetime,
    user_id: str | None = None,
) -> list[Meal]:
    stmt = (
        select(Meal)
        .options(selectinload(Meal.items))
        .where(Meal.recorded_at >= start_utc, Meal.recorded_at < end_utc)
        .order_by(Meal.recorded_at.asc())
    )
    if user_id:
        stmt = stmt.where(Meal.user_id == user_id)
    return list(db.scalars(stmt))


def get_daily_analytics(db: Session, target_date: date, user_id: str | None = None) -> dict:
    """Compute daily meal timeline and nutritional estimates for a local calendar date."""
    tz = get_app_zone()
    start_utc, end_utc = _local_day_bounds_utc(target_date, tz)
    meals = _fetch_meals_in_range(db, start_utc, end_utc, user_id)

    totals = {
        "protein_g": 0.0,
        "carbs_g": 0.0,
        "fat_g": 0.0,
        "fibre_g": 0.0,
        "fruit_servings": 0.0,
        "vegetable_servings": 0.0,
    }
    recorded_categories = set()
    food_items_consumed = 0
    items_missing_nutrition = 0
    uncertain_items_count = 0
    timeline = []

    for meal in meals:
        recorded_categories.add(meal.meal_category)
        meal_totals = compute_meal_totals(meal)
        for key in totals:
            totals[key] = round(totals[key] + meal_totals[key], 1)

        food_items_consumed += len(meal.items)
        items_missing_nutrition += meal_totals["items_with_missing_nutrition"]
        uncertain_items_count += sum(1 for item in meal.items if item.is_uncertain)

        local_dt = ensure_utc(meal.recorded_at).astimezone(tz)
        timeline.append(
            {
                "id": meal.id,
                "recorded_at": local_dt.isoformat(),
                "time_label": local_dt.strftime("%I:%M %p"),
                "meal_category": meal.meal_category,
                "ai_status": meal.ai_status,
                "photo_url": f"/api/meals/{meal.id}/photo",
                "user_notes": meal.user_notes,
                "items": [
                    {
                        "id": item.id,
                        "name_en": item.name_en,
                        "name_ta": item.name_ta,
                        "portion_text": item.portion_text,
                        "is_uncertain": item.is_uncertain,
                        "categories": item.categories,
                    }
                    for item in meal.items
                ],
                "totals": meal_totals,
            }
        )

    missing_main_meals = [slot for slot in MAIN_MEAL_SLOTS if slot not in recorded_categories]

    return {
        "date": target_date.isoformat(),
        "timezone": str(tz),
        "meals_recorded": len(meals),
        "food_items_consumed": food_items_consumed,
        "totals": totals,
        "missing_main_meals": missing_main_meals,
        "items_missing_nutrition": items_missing_nutrition,
        "uncertain_items_count": uncertain_items_count,
        "timeline": timeline,
    }


def get_weekly_analytics(db: Session, end_date: date, user_id: str | None = None) -> dict:
    """Compute 7-day rolling trends ending on end_date (inclusive)."""
    tz = get_app_zone()
    start_date = end_date - timedelta(days=6)
    start_utc, _ = _local_day_bounds_utc(start_date, tz)
    _, end_utc = _local_day_bounds_utc(end_date, tz)
    meals = _fetch_meals_in_range(db, start_utc, end_utc, user_id)

    by_day: dict[str, list[Meal]] = defaultdict(list)
    for meal in meals:
        local_day = ensure_utc(meal.recorded_at).astimezone(tz).date().isoformat()
        by_day[local_day].append(meal)

    days = []
    days_with_meals = 0
    for offset in range(7):
        day = start_date + timedelta(days=offset)
        day_str = day.isoformat()
        day_meals = by_day.get(day_str, [])
        if day_meals:
            days_with_meals += 1
        sums = {
            "protein_g": 0.0,
            "carbs_g": 0.0,
            "fat_g": 0.0,
            "fibre_g": 0.0,
            "fruit_servings": 0.0,
            "vegetable_servings": 0.0,
        }
        for m in day_meals:
            mt = compute_meal_totals(m)
            for k in sums:
                sums[k] = round(sums[k] + mt[k], 1)

        days.append(
            {
                "date": day_str,
                "label": day.strftime("%a %d"),
                "meals_count": len(day_meals),
                **sums,
            }
        )

    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "total_meals": len(meals),
        "days_with_meals": days_with_meals,
        "consistency_pct": round((days_with_meals / 7) * 100, 1),
        "days": days,
    }


def _summarize_month(
    db: Session, year: int, month: int, tz: ZoneInfo, user_id: str | None = None
) -> dict:
    start_utc, end_utc, days_in_month = _local_month_bounds_utc(year, month, tz)
    meals = _fetch_meals_in_range(db, start_utc, end_utc, user_id)

    today_local = datetime.now(tz).date()
    if year == today_local.year and month == today_local.month:
        days_in_scope = today_local.day
    elif date(year, month, 1) > today_local:
        days_in_scope = 0
    else:
        days_in_scope = days_in_month

    by_day: dict[date, list[Meal]] = defaultdict(list)
    category_counts: Counter[str] = Counter({cat: 0 for cat in NUTRITION_CATEGORIES})
    meal_slot_counts: Counter[str] = Counter({slot: 0 for slot in MEAL_CATEGORIES})
    food_counts: Counter[str] = Counter()
    food_tamil_map: dict[str, str] = {}

    total_protein = 0.0
    total_carbs = 0.0
    total_fat = 0.0
    total_fibre = 0.0
    total_fruit = 0.0
    total_veg = 0.0
    items_missing_nutrition = 0
    uncertain_items_count = 0
    total_items = 0

    for meal in meals:
        local_day = ensure_utc(meal.recorded_at).astimezone(tz).date()
        by_day[local_day].append(meal)
        meal_slot_counts[meal.meal_category] += 1

        mt = compute_meal_totals(meal)
        total_protein += mt["protein_g"]
        total_carbs += mt["carbs_g"]
        total_fat += mt["fat_g"]
        total_fibre += mt["fibre_g"]
        total_fruit += mt["fruit_servings"]
        total_veg += mt["vegetable_servings"]
        items_missing_nutrition += mt["items_with_missing_nutrition"]

        for item in meal.items:
            total_items += 1
            if item.is_uncertain:
                uncertain_items_count += 1
            normalized_name = item.name_en.strip().title()
            if normalized_name:
                food_counts[normalized_name] += 1
                if item.name_ta and normalized_name not in food_tamil_map:
                    food_tamil_map[normalized_name] = item.name_ta
            for cat in item.categories:
                if cat in category_counts:
                    category_counts[cat] += 1

    days_with_meals = len(by_day)
    active_divisor = max(days_with_meals, 1)

    daily_series = []
    days_without_records = []
    missing_main_meals_count = 0
    for d in range(1, days_in_month + 1):
        current_day = date(year, month, d)
        day_meals = by_day.get(current_day, [])
        if current_day <= today_local and not day_meals:
            days_without_records.append(current_day.isoformat())
        if current_day <= today_local:
            recorded_slots = {m.meal_category for m in day_meals}
            missing_main_meals_count += sum(1 for slot in MAIN_MEAL_SLOTS if slot not in recorded_slots)

        day_totals = {
            "protein_g": 0.0,
            "carbs_g": 0.0,
            "fat_g": 0.0,
            "fibre_g": 0.0,
            "fruit_servings": 0.0,
            "vegetable_servings": 0.0,
        }
        for m in day_meals:
            mt = compute_meal_totals(m)
            for k in day_totals:
                day_totals[k] = round(day_totals[k] + mt[k], 1)

        daily_series.append(
            {
                "date": current_day.isoformat(),
                "day": d,
                "meals_count": len(day_meals),
                **day_totals,
            }
        )

    consistency_pct = (
        round((days_with_meals / days_in_scope) * 100, 1) if days_in_scope > 0 else 0.0
    )

    return {
        "month": f"{year:04d}-{month:02d}",
        "days_in_month": days_in_month,
        "days_in_scope": days_in_scope,
        "total_meals_recorded": len(meals),
        "total_food_items": total_items,
        "days_with_meals": days_with_meals,
        "meal_consistency_pct": consistency_pct,
        "food_variety_count": len(food_counts),
        "averages_per_logged_day": {
            "protein_g": round(total_protein / active_divisor, 1) if meals else 0.0,
            "carbs_g": round(total_carbs / active_divisor, 1) if meals else 0.0,
            "fat_g": round(total_fat / active_divisor, 1) if meals else 0.0,
            "fibre_g": round(total_fibre / active_divisor, 1) if meals else 0.0,
            "fruit_servings": round(total_fruit / active_divisor, 2) if meals else 0.0,
            "vegetable_servings": round(total_veg / active_divisor, 2) if meals else 0.0,
        },
        "totals": {
            "protein_g": round(total_protein, 1),
            "carbs_g": round(total_carbs, 1),
            "fat_g": round(total_fat, 1),
            "fibre_g": round(total_fibre, 1),
            "fruit_servings": round(total_fruit, 1),
            "vegetable_servings": round(total_veg, 1),
        },
        "category_distribution": [
            {"category": cat, "count": category_counts[cat]} for cat in NUTRITION_CATEGORIES
        ],
        "meal_slot_distribution": [
            {"meal_category": slot, "count": meal_slot_counts[slot]} for slot in MEAL_CATEGORIES
        ],
        "top_foods": [
            {"name_en": name, "name_ta": food_tamil_map.get(name, ""), "count": count}
            for name, count in food_counts.most_common(12)
        ],
        "missing_data": {
            "missing_main_meals_count": missing_main_meals_count,
            "days_without_records_count": len(days_without_records),
            "days_without_records": days_without_records,
            "items_missing_nutrition": items_missing_nutrition,
            "uncertain_items_count": uncertain_items_count,
        },
        "daily_series": daily_series,
    }


def get_monthly_analytics(db: Session, year: int, month: int, user_id: str | None = None) -> dict:
    """Compute monthly summary plus month-over-month comparison with the prior month."""
    tz = get_app_zone()
    current = _summarize_month(db, year, month, tz, user_id)

    prev_year, prev_month = (year - 1, 12) if month == 1 else (year, month - 1)
    previous = _summarize_month(db, prev_year, prev_month, tz, user_id)

    curr_avg = current["averages_per_logged_day"]
    prev_avg = previous["averages_per_logged_day"]

    current["previous_month_comparison"] = {
        "previous_month": previous["month"],
        "previous_total_meals": previous["total_meals_recorded"],
        "previous_consistency_pct": previous["meal_consistency_pct"],
        "previous_averages": prev_avg,
        "deltas": {
            "meals_delta": current["total_meals_recorded"] - previous["total_meals_recorded"],
            "consistency_delta_pct": round(
                current["meal_consistency_pct"] - previous["meal_consistency_pct"], 1
            ),
            "protein_avg_delta_g": round(curr_avg["protein_g"] - prev_avg["protein_g"], 1),
            "carbs_avg_delta_g": round(curr_avg["carbs_g"] - prev_avg["carbs_g"], 1),
            "fibre_avg_delta_g": round(curr_avg["fibre_g"] - prev_avg["fibre_g"], 1),
            "fruit_avg_delta": round(curr_avg["fruit_servings"] - prev_avg["fruit_servings"], 2),
            "vegetable_avg_delta": round(
                curr_avg["vegetable_servings"] - prev_avg["vegetable_servings"], 2
            ),
        },
    }
    return current
