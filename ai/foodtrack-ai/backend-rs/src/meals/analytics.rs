use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveTime, TimeZone, Utc};
use chrono_tz::Tz;
use serde::Serialize;
use sqlx::PgPool;

use crate::{
    db::{MealItemRow, MealRow, MEAL_CATEGORIES, MEAL_COLS, NUTRITION_CATEGORIES},
    error::AppError,
};

pub const MAIN_MEAL_SLOTS: &[&str] = &["breakfast", "lunch", "dinner"];

#[derive(Clone, Debug, Serialize)]
pub struct MealTotalsOut {
    pub protein_g: f64,
    pub carbs_g: f64,
    pub fat_g: f64,
    pub fibre_g: f64,
    pub fruit_servings: f64,
    pub vegetable_servings: f64,
    pub items_with_missing_nutrition: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct MacroSums {
    pub protein_g: f64,
    pub carbs_g: f64,
    pub fat_g: f64,
    pub fibre_g: f64,
    pub fruit_servings: f64,
    pub vegetable_servings: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct TimelineItemOut {
    pub id: String,
    pub name_en: String,
    pub name_ta: String,
    pub portion_text: String,
    pub is_uncertain: bool,
    pub categories: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct DailyTimelineEntry {
    pub id: String,
    pub recorded_at: String,
    pub time_label: String,
    pub meal_category: String,
    pub ai_status: String,
    pub photo_url: String,
    pub user_notes: String,
    pub items: Vec<TimelineItemOut>,
    pub totals: MealTotalsOut,
}

#[derive(Clone, Debug, Serialize)]
pub struct DailyAnalytics {
    pub date: String,
    pub timezone: String,
    pub meals_recorded: usize,
    pub food_items_consumed: usize,
    pub totals: MacroSums,
    pub missing_main_meals: Vec<String>,
    pub items_missing_nutrition: usize,
    pub uncertain_items_count: usize,
    pub timeline: Vec<DailyTimelineEntry>,
}

#[derive(Clone, Debug, Serialize)]
pub struct WeeklyDayPoint {
    pub date: String,
    pub label: String,
    pub meals_count: usize,
    pub protein_g: f64,
    pub carbs_g: f64,
    pub fat_g: f64,
    pub fibre_g: f64,
    pub fruit_servings: f64,
    pub vegetable_servings: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct WeeklyAnalytics {
    pub start_date: String,
    pub end_date: String,
    pub total_meals: usize,
    pub days_with_meals: usize,
    pub consistency_pct: f64,
    pub days: Vec<WeeklyDayPoint>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CategoryCount {
    pub category: String,
    pub count: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct MealSlotCount {
    pub meal_category: String,
    pub count: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct TopFoodEntry {
    pub name_en: String,
    pub name_ta: String,
    pub count: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct MissingDataSummary {
    pub missing_main_meals_count: usize,
    pub days_without_records_count: usize,
    pub days_without_records: Vec<String>,
    pub items_missing_nutrition: usize,
    pub uncertain_items_count: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct MonthlyDayPoint {
    pub date: String,
    pub day: u32,
    pub meals_count: usize,
    pub protein_g: f64,
    pub carbs_g: f64,
    pub fat_g: f64,
    pub fibre_g: f64,
    pub fruit_servings: f64,
    pub vegetable_servings: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct MonthDeltas {
    pub meals_delta: i64,
    pub consistency_delta_pct: f64,
    pub protein_avg_delta_g: f64,
    pub carbs_avg_delta_g: f64,
    pub fibre_avg_delta_g: f64,
    pub fruit_avg_delta: f64,
    pub vegetable_avg_delta: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct PreviousMonthComparison {
    pub previous_month: String,
    pub previous_total_meals: usize,
    pub previous_consistency_pct: f64,
    pub previous_averages: MacroSums,
    pub deltas: MonthDeltas,
}

#[derive(Clone, Debug, Serialize)]
pub struct MonthlyAnalytics {
    pub month: String,
    pub days_in_month: u32,
    pub days_in_scope: u32,
    pub total_meals_recorded: usize,
    pub total_food_items: usize,
    pub days_with_meals: usize,
    pub meal_consistency_pct: f64,
    pub food_variety_count: usize,
    pub averages_per_logged_day: MacroSums,
    pub totals: MacroSums,
    pub category_distribution: Vec<CategoryCount>,
    pub meal_slot_distribution: Vec<MealSlotCount>,
    pub top_foods: Vec<TopFoodEntry>,
    pub missing_data: MissingDataSummary,
    pub daily_series: Vec<MonthlyDayPoint>,
    pub previous_month_comparison: PreviousMonthComparison,
}

pub fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

pub fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

pub fn parse_tz(tz_name: &str) -> Tz {
    tz_name.parse::<Tz>().unwrap_or(chrono_tz::Asia::Kolkata)
}

pub fn local_day_bounds_utc(day: NaiveDate, tz: Tz) -> (DateTime<Utc>, DateTime<Utc>) {
    let start_naive = day.and_time(NaiveTime::MIN);
    let end_naive = (day + Duration::days(1)).and_time(NaiveTime::MIN);
    let start_local = tz.from_local_datetime(&start_naive).earliest().unwrap();
    let end_local = tz.from_local_datetime(&end_naive).earliest().unwrap();
    (start_local.with_timezone(&Utc), end_local.with_timezone(&Utc))
}

pub fn days_in_month_count(year: i32, month: u32) -> u32 {
    let next = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1).unwrap()
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1).unwrap()
    };
    let start = NaiveDate::from_ymd_opt(year, month, 1).unwrap();
    (next - start).num_days() as u32
}

pub fn local_month_bounds_utc(year: i32, month: u32, tz: Tz) -> (DateTime<Utc>, DateTime<Utc>, u32) {
    let days = days_in_month_count(year, month);
    let start_day = NaiveDate::from_ymd_opt(year, month, 1).unwrap();
    let end_day = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1).unwrap()
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1).unwrap()
    };
    let start_local = tz
        .from_local_datetime(&start_day.and_time(NaiveTime::MIN))
        .earliest()
        .unwrap();
    let end_local = tz
        .from_local_datetime(&end_day.and_time(NaiveTime::MIN))
        .earliest()
        .unwrap();
    (
        start_local.with_timezone(&Utc),
        end_local.with_timezone(&Utc),
        days,
    )
}

pub fn json_str_vec(val: &serde_json::Value) -> Vec<String> {
    val.as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default()
}

pub fn compute_meal_totals(items: &[MealItemRow]) -> MealTotalsOut {
    let mut protein = 0.0;
    let mut carbs = 0.0;
    let mut fat = 0.0;
    let mut fibre = 0.0;
    let mut fruit = 0.0;
    let mut veg = 0.0;
    let mut missing = 0usize;

    for item in items {
        if item.protein_g.is_none()
            || item.carbs_g.is_none()
            || item.fat_g.is_none()
            || item.fibre_g.is_none()
        {
            missing += 1;
        }
        protein += item.protein_g.unwrap_or(0.0);
        carbs += item.carbs_g.unwrap_or(0.0);
        fat += item.fat_g.unwrap_or(0.0);
        fibre += item.fibre_g.unwrap_or(0.0);
        fruit += item.fruit_servings.unwrap_or(0.0);
        veg += item.vegetable_servings.unwrap_or(0.0);
    }

    MealTotalsOut {
        protein_g: round1(protein),
        carbs_g: round1(carbs),
        fat_g: round1(fat),
        fibre_g: round1(fibre),
        fruit_servings: round1(fruit),
        vegetable_servings: round1(veg),
        items_with_missing_nutrition: missing,
    }
}

pub async fn fetch_meals_with_items_in_range(
    db: &PgPool,
    start_utc: DateTime<Utc>,
    end_utc: DateTime<Utc>,
    user_id: Option<&str>,
) -> Result<Vec<(MealRow, Vec<MealItemRow>)>, AppError> {
    let meals: Vec<MealRow> = if let Some(uid) = user_id {
        let q = format!(
            "SELECT {MEAL_COLS} FROM meals WHERE recorded_at >= $1 AND recorded_at < $2 AND user_id = $3 ORDER BY recorded_at ASC"
        );
        sqlx::query_as(&q)
            .bind(start_utc)
            .bind(end_utc)
            .bind(uid)
            .fetch_all(db)
            .await?
    } else {
        let q = format!(
            "SELECT {MEAL_COLS} FROM meals WHERE recorded_at >= $1 AND recorded_at < $2 ORDER BY recorded_at ASC"
        );
        sqlx::query_as(&q)
            .bind(start_utc)
            .bind(end_utc)
            .fetch_all(db)
            .await?
    };

    if meals.is_empty() {
        return Ok(Vec::new());
    }

    let meal_ids: Vec<String> = meals.iter().map(|m| m.id.clone()).collect();
    let all_items: Vec<MealItemRow> = sqlx::query_as(
        "SELECT * FROM meal_items WHERE meal_id = ANY($1) ORDER BY sort_order ASC",
    )
    .bind(&meal_ids)
    .fetch_all(db)
    .await?;

    let mut grouped: HashMap<String, Vec<MealItemRow>> = HashMap::new();
    for item in all_items {
        grouped.entry(item.meal_id.clone()).or_default().push(item);
    }

    Ok(meals
        .into_iter()
        .map(|m| {
            let items = grouped.remove(&m.id).unwrap_or_default();
            (m, items)
        })
        .collect())
}

pub async fn get_daily_analytics(
    db: &PgPool,
    target_date: NaiveDate,
    tz: Tz,
    user_id: Option<&str>,
) -> Result<DailyAnalytics, AppError> {
    let (start_utc, end_utc) = local_day_bounds_utc(target_date, tz);
    let meals = fetch_meals_with_items_in_range(db, start_utc, end_utc, user_id).await?;

    let mut totals = MacroSums {
        protein_g: 0.0,
        carbs_g: 0.0,
        fat_g: 0.0,
        fibre_g: 0.0,
        fruit_servings: 0.0,
        vegetable_servings: 0.0,
    };
    let mut recorded_categories = HashSet::new();
    let mut food_items_consumed = 0usize;
    let mut items_missing_nutrition = 0usize;
    let mut uncertain_items_count = 0usize;
    let mut timeline = Vec::with_capacity(meals.len());

    for (meal, items) in &meals {
        recorded_categories.insert(meal.meal_category.as_str());
        let mt = compute_meal_totals(items);
        totals.protein_g = round1(totals.protein_g + mt.protein_g);
        totals.carbs_g = round1(totals.carbs_g + mt.carbs_g);
        totals.fat_g = round1(totals.fat_g + mt.fat_g);
        totals.fibre_g = round1(totals.fibre_g + mt.fibre_g);
        totals.fruit_servings = round1(totals.fruit_servings + mt.fruit_servings);
        totals.vegetable_servings = round1(totals.vegetable_servings + mt.vegetable_servings);

        food_items_consumed += items.len();
        items_missing_nutrition += mt.items_with_missing_nutrition;
        uncertain_items_count += items.iter().filter(|i| i.is_uncertain).count();

        let local_dt = meal.recorded_at.with_timezone(&tz);
        timeline.push(DailyTimelineEntry {
            id: meal.id.clone(),
            recorded_at: local_dt.to_rfc3339(),
            time_label: local_dt.format("%I:%M %p").to_string(),
            meal_category: meal.meal_category.clone(),
            ai_status: meal.ai_status.clone(),
            photo_url: format!("/api/meals/{}/photo", meal.id),
            user_notes: meal.user_notes.clone(),
            items: items
                .iter()
                .map(|i| TimelineItemOut {
                    id: i.id.clone(),
                    name_en: i.name_en.clone(),
                    name_ta: i.name_ta.clone(),
                    portion_text: i.portion_text.clone(),
                    is_uncertain: i.is_uncertain,
                    categories: json_str_vec(&i.categories),
                })
                .collect(),
            totals: mt,
        });
    }

    let missing_main_meals = MAIN_MEAL_SLOTS
        .iter()
        .filter(|slot| !recorded_categories.contains(**slot))
        .map(|s| s.to_string())
        .collect();

    Ok(DailyAnalytics {
        date: target_date.format("%Y-%m-%d").to_string(),
        timezone: tz.name().to_string(),
        meals_recorded: meals.len(),
        food_items_consumed,
        totals,
        missing_main_meals,
        items_missing_nutrition,
        uncertain_items_count,
        timeline,
    })
}

pub async fn get_weekly_analytics(
    db: &PgPool,
    end_date: NaiveDate,
    tz: Tz,
    user_id: Option<&str>,
) -> Result<WeeklyAnalytics, AppError> {
    let start_date = end_date - Duration::days(6);
    let (start_utc, _) = local_day_bounds_utc(start_date, tz);
    let (_, end_utc) = local_day_bounds_utc(end_date, tz);
    let meals = fetch_meals_with_items_in_range(db, start_utc, end_utc, user_id).await?;

    let mut by_day: HashMap<NaiveDate, Vec<&(MealRow, Vec<MealItemRow>)>> = HashMap::new();
    for entry in &meals {
        let local_day = entry.0.recorded_at.with_timezone(&tz).date_naive();
        by_day.entry(local_day).or_default().push(entry);
    }

    let mut days = Vec::with_capacity(7);
    let mut days_with_meals = 0usize;
    for offset in 0..7 {
        let day = start_date + Duration::days(offset);
        let day_meals = by_day.get(&day);
        let count = day_meals.map(|v| v.len()).unwrap_or(0);
        if count > 0 {
            days_with_meals += 1;
        }
        let (mut p, mut c, mut f, mut fb, mut fr, mut vg) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        if let Some(list) = day_meals {
            for (_, items) in list {
                let mt = compute_meal_totals(items);
                p = round1(p + mt.protein_g);
                c = round1(c + mt.carbs_g);
                f = round1(f + mt.fat_g);
                fb = round1(fb + mt.fibre_g);
                fr = round1(fr + mt.fruit_servings);
                vg = round1(vg + mt.vegetable_servings);
            }
        }
        days.push(WeeklyDayPoint {
            date: day.format("%Y-%m-%d").to_string(),
            label: day.format("%a %d").to_string(),
            meals_count: count,
            protein_g: p,
            carbs_g: c,
            fat_g: f,
            fibre_g: fb,
            fruit_servings: fr,
            vegetable_servings: vg,
        });
    }

    Ok(WeeklyAnalytics {
        start_date: start_date.format("%Y-%m-%d").to_string(),
        end_date: end_date.format("%Y-%m-%d").to_string(),
        total_meals: meals.len(),
        days_with_meals,
        consistency_pct: round1((days_with_meals as f64 / 7.0) * 100.0),
        days,
    })
}

fn title_case(s: &str) -> String {
    s.split_whitespace()
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => {
                    first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase()
                }
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

async fn summarize_month(
    db: &PgPool,
    year: i32,
    month: u32,
    tz: Tz,
    user_id: Option<&str>,
) -> Result<MonthlyAnalytics, AppError> {
    let (start_utc, end_utc, days_in_month) = local_month_bounds_utc(year, month, tz);
    let meals = fetch_meals_with_items_in_range(db, start_utc, end_utc, user_id).await?;
    let today_local = Utc::now().with_timezone(&tz).date_naive();

    let first_of_month = NaiveDate::from_ymd_opt(year, month, 1).unwrap();
    let days_in_scope = if year == today_local.year() && month == today_local.month() {
        today_local.day()
    } else if first_of_month > today_local {
        0
    } else {
        days_in_month
    };

    let mut by_day: BTreeMap<NaiveDate, Vec<&(MealRow, Vec<MealItemRow>)>> = BTreeMap::new();
    let mut cat_counts: HashMap<String, usize> =
        NUTRITION_CATEGORIES.iter().map(|c| (c.to_string(), 0)).collect();
    let mut slot_counts: HashMap<String, usize> =
        MEAL_CATEGORIES.iter().map(|s| (s.to_string(), 0)).collect();
    let mut food_counts: HashMap<String, usize> = HashMap::new();
    let mut food_ta: HashMap<String, String> = HashMap::new();

    let (mut tp, mut tc, mut tf, mut tfb, mut tfr, mut tvg) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    let mut items_missing_nutrition = 0usize;
    let mut uncertain_items_count = 0usize;
    let mut total_items = 0usize;

    for entry in &meals {
        let (meal, items) = entry;
        let local_day = meal.recorded_at.with_timezone(&tz).date_naive();
        by_day.entry(local_day).or_default().push(entry);
        *slot_counts.entry(meal.meal_category.clone()).or_insert(0) += 1;

        let mt = compute_meal_totals(items);
        tp += mt.protein_g;
        tc += mt.carbs_g;
        tf += mt.fat_g;
        tfb += mt.fibre_g;
        tfr += mt.fruit_servings;
        tvg += mt.vegetable_servings;
        items_missing_nutrition += mt.items_with_missing_nutrition;

        for item in items {
            total_items += 1;
            if item.is_uncertain {
                uncertain_items_count += 1;
            }
            let norm = title_case(item.name_en.trim());
            if !norm.is_empty() {
                *food_counts.entry(norm.clone()).or_insert(0) += 1;
                if !item.name_ta.is_empty() && !food_ta.contains_key(&norm) {
                    food_ta.insert(norm, item.name_ta.clone());
                }
            }
            for cat in json_str_vec(&item.categories) {
                if let Some(cnt) = cat_counts.get_mut(&cat) {
                    *cnt += 1;
                }
            }
        }
    }

    let days_with_meals = by_day.len();
    let active_divisor = days_with_meals.max(1) as f64;
    let has_meals = !meals.is_empty();

    let averages_per_logged_day = MacroSums {
        protein_g: if has_meals { round1(tp / active_divisor) } else { 0.0 },
        carbs_g: if has_meals { round1(tc / active_divisor) } else { 0.0 },
        fat_g: if has_meals { round1(tf / active_divisor) } else { 0.0 },
        fibre_g: if has_meals { round1(tfb / active_divisor) } else { 0.0 },
        fruit_servings: if has_meals { round2(tfr / active_divisor) } else { 0.0 },
        vegetable_servings: if has_meals { round2(tvg / active_divisor) } else { 0.0 },
    };

    let mut daily_series = Vec::with_capacity(days_in_month as usize);
    let mut days_without_records = Vec::new();
    let mut missing_main_meals_count = 0usize;

    for d in 1..=days_in_month {
        let current_day = NaiveDate::from_ymd_opt(year, month, d).unwrap();
        let day_meals = by_day.get(&current_day);
        let count = day_meals.map(|v| v.len()).unwrap_or(0);
        if current_day <= today_local && count == 0 {
            days_without_records.push(current_day.format("%Y-%m-%d").to_string());
        }
        if current_day <= today_local {
            let slots: HashSet<&str> = day_meals
                .map(|v| v.iter().map(|(m, _)| m.meal_category.as_str()).collect())
                .unwrap_or_default();
            missing_main_meals_count += MAIN_MEAL_SLOTS
                .iter()
                .filter(|s| !slots.contains(**s))
                .count();
        }
        let (mut dp, mut dc, mut df, mut dfb, mut dfr, mut dvg) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        if let Some(list) = day_meals {
            for (_, items) in list {
                let mt = compute_meal_totals(items);
                dp = round1(dp + mt.protein_g);
                dc = round1(dc + mt.carbs_g);
                df = round1(df + mt.fat_g);
                dfb = round1(dfb + mt.fibre_g);
                dfr = round1(dfr + mt.fruit_servings);
                dvg = round1(dvg + mt.vegetable_servings);
            }
        }
        daily_series.push(MonthlyDayPoint {
            date: current_day.format("%Y-%m-%d").to_string(),
            day: d,
            meals_count: count,
            protein_g: dp,
            carbs_g: dc,
            fat_g: df,
            fibre_g: dfb,
            fruit_servings: dfr,
            vegetable_servings: dvg,
        });
    }

    let consistency_pct = if days_in_scope > 0 {
        round1((days_with_meals as f64 / days_in_scope as f64) * 100.0)
    } else {
        0.0
    };

    let mut top_vec: Vec<(String, usize)> = food_counts.iter().map(|(k, v)| (k.clone(), *v)).collect();
    top_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let top_foods = top_vec
        .into_iter()
        .take(12)
        .map(|(name, count)| TopFoodEntry {
            name_ta: food_ta.get(&name).cloned().unwrap_or_default(),
            name_en: name,
            count,
        })
        .collect();

    Ok(MonthlyAnalytics {
        month: format!("{year:04}-{month:02}"),
        days_in_month,
        days_in_scope,
        total_meals_recorded: meals.len(),
        total_food_items: total_items,
        days_with_meals,
        meal_consistency_pct: consistency_pct,
        food_variety_count: food_counts.len(),
        averages_per_logged_day,
        totals: MacroSums {
            protein_g: round1(tp),
            carbs_g: round1(tc),
            fat_g: round1(tf),
            fibre_g: round1(tfb),
            fruit_servings: round1(tfr),
            vegetable_servings: round1(tvg),
        },
        category_distribution: NUTRITION_CATEGORIES
            .iter()
            .map(|c| CategoryCount {
                category: c.to_string(),
                count: *cat_counts.get(*c).unwrap_or(&0),
            })
            .collect(),
        meal_slot_distribution: MEAL_CATEGORIES
            .iter()
            .map(|s| MealSlotCount {
                meal_category: s.to_string(),
                count: *slot_counts.get(*s).unwrap_or(&0),
            })
            .collect(),
        top_foods,
        missing_data: MissingDataSummary {
            missing_main_meals_count,
            days_without_records_count: days_without_records.len(),
            days_without_records,
            items_missing_nutrition,
            uncertain_items_count,
        },
        daily_series,
        previous_month_comparison: PreviousMonthComparison {
            previous_month: String::new(),
            previous_total_meals: 0,
            previous_consistency_pct: 0.0,
            previous_averages: MacroSums {
                protein_g: 0.0,
                carbs_g: 0.0,
                fat_g: 0.0,
                fibre_g: 0.0,
                fruit_servings: 0.0,
                vegetable_servings: 0.0,
            },
            deltas: MonthDeltas {
                meals_delta: 0,
                consistency_delta_pct: 0.0,
                protein_avg_delta_g: 0.0,
                carbs_avg_delta_g: 0.0,
                fibre_avg_delta_g: 0.0,
                fruit_avg_delta: 0.0,
                vegetable_avg_delta: 0.0,
            },
        },
    })
}

pub async fn get_monthly_analytics(
    db: &PgPool,
    year: i32,
    month: u32,
    tz: Tz,
    user_id: Option<&str>,
) -> Result<MonthlyAnalytics, AppError> {
    let mut current = summarize_month(db, year, month, tz, user_id).await?;
    let (prev_year, prev_month) = if month == 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    };
    let prev = summarize_month(db, prev_year, prev_month, tz, user_id).await?;

    current.previous_month_comparison = PreviousMonthComparison {
        previous_month: prev.month.clone(),
        previous_total_meals: prev.total_meals_recorded,
        previous_consistency_pct: prev.meal_consistency_pct,
        previous_averages: prev.averages_per_logged_day.clone(),
        deltas: MonthDeltas {
            meals_delta: current.total_meals_recorded as i64 - prev.total_meals_recorded as i64,
            consistency_delta_pct: round1(current.meal_consistency_pct - prev.meal_consistency_pct),
            protein_avg_delta_g: round1(
                current.averages_per_logged_day.protein_g - prev.averages_per_logged_day.protein_g,
            ),
            carbs_avg_delta_g: round1(
                current.averages_per_logged_day.carbs_g - prev.averages_per_logged_day.carbs_g,
            ),
            fibre_avg_delta_g: round1(
                current.averages_per_logged_day.fibre_g - prev.averages_per_logged_day.fibre_g,
            ),
            fruit_avg_delta: round2(
                current.averages_per_logged_day.fruit_servings
                    - prev.averages_per_logged_day.fruit_servings,
            ),
            vegetable_avg_delta: round2(
                current.averages_per_logged_day.vegetable_servings
                    - prev.averages_per_logged_day.vegetable_servings,
            ),
        },
    };

    Ok(current)
}
