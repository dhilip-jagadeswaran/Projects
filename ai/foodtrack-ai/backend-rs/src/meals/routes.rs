use axum::{
    body::Body,
    extract::{Multipart, Path, Query, State},
    http::{header, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{
    auth::routes::{AdminUser, AuthUser},
    db::{MealItemRow, MealRow, UserRow, MEAL_CATEGORIES, MEAL_COLS, NUTRITION_CATEGORIES},
    error::AppError,
    integrations::{
        pdf_report::build_monthly_pdf,
        sheets_sync::{delete_meal_from_sheets, sync_all_pending_to_sheets, sync_meal_to_sheets},
    },
    meals::{
        analytics::{
            compute_meal_totals, get_daily_analytics, get_monthly_analytics, get_weekly_analytics,
            json_str_vec, local_day_bounds_utc, local_month_bounds_utc, parse_tz, MealTotalsOut,
        },
        storage::{delete_photo_file, normalize_to_jpeg, resolve_photo_path, save_jpeg_bytes},
    },
    state::AppState,
    vision::provider::analyze_with_configured_provider,
};

#[derive(Serialize)]
pub struct MealItemOut {
    pub id: String,
    pub sort_order: i32,
    pub name_en: String,
    pub name_ta: String,
    pub is_mixed_dish: bool,
    pub observed_components: Vec<String>,
    pub portion_text: String,
    pub portion_uncertainty: String,
    pub confidence: Option<f64>,
    pub is_uncertain: bool,
    pub uncertainty_reason: String,
    pub categories: Vec<String>,
    pub protein_g: Option<f64>,
    pub carbs_g: Option<f64>,
    pub fat_g: Option<f64>,
    pub fibre_g: Option<f64>,
    pub fruit_servings: Option<f64>,
    pub vegetable_servings: Option<f64>,
    pub is_user_corrected: bool,
}

impl From<&MealItemRow> for MealItemOut {
    fn from(r: &MealItemRow) -> Self {
        Self {
            id: r.id.clone(),
            sort_order: r.sort_order,
            name_en: r.name_en.clone(),
            name_ta: r.name_ta.clone(),
            is_mixed_dish: r.is_mixed_dish,
            observed_components: json_str_vec(&r.observed_components),
            portion_text: r.portion_text.clone(),
            portion_uncertainty: r.portion_uncertainty.clone(),
            confidence: r.confidence,
            is_uncertain: r.is_uncertain,
            uncertainty_reason: r.uncertainty_reason.clone(),
            categories: json_str_vec(&r.categories),
            protein_g: r.protein_g,
            carbs_g: r.carbs_g,
            fat_g: r.fat_g,
            fibre_g: r.fibre_g,
            fruit_servings: r.fruit_servings,
            vegetable_servings: r.vegetable_servings,
            is_user_corrected: r.is_user_corrected,
        }
    }
}

#[derive(Serialize)]
pub struct MealOut {
    pub id: String,
    pub user_id: String,
    pub recorded_at: DateTime<Utc>,
    pub meal_category: String,
    pub photo_url: String,
    pub user_notes: String,
    pub ai_status: String,
    pub ai_model: String,
    pub ai_disclaimer: String,
    pub ai_error: Option<String>,
    pub sheets_synced_at: Option<DateTime<Utc>>,
    pub sheets_sync_error: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub items: Vec<MealItemOut>,
    pub totals: MealTotalsOut,
}

fn serialize_meal(meal: MealRow, items: Vec<MealItemRow>) -> MealOut {
    let totals = compute_meal_totals(&items);
    let item_outs = items.iter().map(Into::into).collect();
    MealOut {
        photo_url: format!("/api/meals/{}/photo", meal.id),
        id: meal.id,
        user_id: meal.user_id,
        recorded_at: meal.recorded_at,
        meal_category: meal.meal_category,
        user_notes: meal.user_notes,
        ai_status: meal.ai_status,
        ai_model: meal.ai_model,
        ai_disclaimer: meal.ai_disclaimer,
        ai_error: meal.ai_error,
        sheets_synced_at: meal.sheets_synced_at,
        sheets_sync_error: meal.sheets_sync_error,
        created_at: meal.created_at,
        updated_at: meal.updated_at,
        items: item_outs,
        totals,
    }
}

#[derive(Deserialize)]
pub struct MealItemIn {
    pub name_en: String,
    #[serde(default)]
    pub name_ta: String,
    #[serde(default)]
    pub is_mixed_dish: bool,
    #[serde(default)]
    pub observed_components: Vec<String>,
    #[serde(default)]
    pub portion_text: String,
    #[serde(default = "default_medium")]
    pub portion_uncertainty: String,
    pub confidence: Option<f64>,
    #[serde(default)]
    pub is_uncertain: bool,
    #[serde(default)]
    pub uncertainty_reason: String,
    #[serde(default)]
    pub categories: Vec<String>,
    pub protein_g: Option<f64>,
    pub carbs_g: Option<f64>,
    pub fat_g: Option<f64>,
    pub fibre_g: Option<f64>,
    pub fruit_servings: Option<f64>,
    pub vegetable_servings: Option<f64>,
    #[serde(default = "default_true")]
    pub is_user_corrected: bool,
}

fn default_medium() -> String {
    "medium".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Deserialize)]
pub struct MealUpdateRequest {
    pub meal_category: Option<String>,
    pub recorded_at: Option<DateTime<Utc>>,
    pub user_notes: Option<String>,
    pub items: Option<Vec<MealItemIn>>,
}

#[derive(Deserialize)]
pub struct ListMealsQuery {
    pub date: Option<String>,
    pub month: Option<String>,
    pub meal_category: Option<String>,
    pub user_id: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Deserialize)]
pub struct DailyQuery {
    pub date: Option<String>,
    pub user_id: Option<String>,
}

#[derive(Deserialize)]
pub struct WeeklyQuery {
    pub end_date: Option<String>,
    pub user_id: Option<String>,
}

#[derive(Deserialize)]
pub struct MonthlyQuery {
    pub month: Option<String>,
    pub user_id: Option<String>,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/meals/analyze-upload", post(upload_and_analyze_meal))
        .route("/api/meals", get(list_meals))
        .route("/api/meals/{meal_id}", get(get_meal).put(update_meal).delete(delete_meal))
        .route("/api/meals/{meal_id}/photo", get(get_meal_photo))
        .route("/api/meals/{meal_id}/reanalyze", post(reanalyze_meal))
        .route("/api/analytics/daily", get(daily_analytics))
        .route("/api/analytics/weekly", get(weekly_analytics))
        .route("/api/analytics/monthly", get(monthly_analytics))
        .route("/api/reports/monthly.pdf", get(download_monthly_pdf))
        .route("/api/integrations/sheets/status", get(sheets_status))
        .route("/api/integrations/sheets/sync", post(trigger_sheets_sync))
}

fn scoped_user_id<'a>(user: &'a UserRow, requested: Option<&'a str>) -> Option<&'a str> {
    if user.role == "admin" {
        requested.filter(|s| !s.is_empty())
    } else {
        Some(user.id.as_str())
    }
}

fn parse_month_str(raw: Option<&str>, state: &AppState) -> Result<(i32, u32), AppError> {
    let tz = parse_tz(&state.settings.app_timezone);
    let Some(s) = raw.filter(|v| !v.is_empty()) else {
        let now_local = Utc::now().with_timezone(&tz);
        return Ok((now_local.year(), now_local.month()));
    };
    let (y_s, m_s) = s
        .split_once('-')
        .ok_or_else(|| AppError::bad_request("Invalid month format; expected YYYY-MM"))?;
    let y: i32 = y_s
        .parse()
        .map_err(|_| AppError::bad_request("Invalid month format; expected YYYY-MM"))?;
    let m: u32 = m_s
        .parse()
        .map_err(|_| AppError::bad_request("Invalid month format; expected YYYY-MM"))?;
    if !(2000..=2100).contains(&y) || !(1..=12).contains(&m) {
        return Err(AppError::bad_request("Invalid month range"));
    }
    Ok((y, m))
}

fn parse_date_str(raw: &str) -> Result<NaiveDate, AppError> {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d")
        .map_err(|_| AppError::bad_request("Invalid date format; expected YYYY-MM-DD"))
}

fn parse_recorded_at(raw: Option<&str>) -> Result<DateTime<Utc>, AppError> {
    let Some(s) = raw.filter(|v| !v.trim().is_empty()) else {
        return Ok(Utc::now());
    };
    DateTime::parse_from_rfc3339(s)
        .map(|dt| dt.with_timezone(&Utc))
        .map_err(|_| AppError::bad_request("Invalid recorded_at timestamp format; expected ISO-8601"))
}

async fn load_meal_authorized(
    state: &AppState,
    meal_id: &str,
    user: &UserRow,
) -> Result<(MealRow, Vec<MealItemRow>), AppError> {
    let q = format!("SELECT {MEAL_COLS} FROM meals WHERE id = $1");
    let meal: MealRow = sqlx::query_as(&q)
        .bind(meal_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::not_found("Meal not found"))?;
    if user.role != "admin" && meal.user_id != user.id {
        return Err(AppError::forbidden("Access denied"));
    }
    let items: Vec<MealItemRow> =
        sqlx::query_as("SELECT * FROM meal_items WHERE meal_id = $1 ORDER BY sort_order ASC")
            .bind(meal_id)
            .fetch_all(&state.db)
            .await?;
    Ok((meal, items))
}

async fn load_meal_photo_bytes(state: &AppState, meal: &MealRow) -> Result<Vec<u8>, AppError> {
    if let Ok(abs) = resolve_photo_path(&state.settings.upload_dir, &meal.photo_path) {
        if let Ok(bytes) = tokio::fs::read(abs).await {
            return Ok(bytes);
        }
    }
    let db_bytes: Option<Vec<u8>> =
        sqlx::query_scalar("SELECT photo_data FROM meals WHERE id = $1")
            .bind(&meal.id)
            .fetch_optional(&state.db)
            .await?
            .flatten();
    db_bytes.ok_or_else(|| AppError::not_found("Photo file not found"))
}

async fn apply_vision_and_persist(
    state: &AppState,
    meal_id: &str,
    photo_bytes: &[u8],
    meal_category: &str,
    user_notes: &str,
) -> Result<(), AppError> {
    match analyze_with_configured_provider(
        &state.http,
        &state.settings,
        photo_bytes,
        meal_category,
        user_notes,
    )
    .await
    {
        Ok(out) => {
            let raw_json = serde_json::to_value(&out.result).ok();
            let mut tx = state.db.begin().await?;
            sqlx::query(
                "UPDATE meals
                 SET ai_status = 'analyzed', ai_model = $1, ai_raw_json = $2, ai_disclaimer = $3, ai_error = NULL, updated_at = $4
                 WHERE id = $5",
            )
            .bind(&out.model_name)
            .bind(raw_json)
            .bind(&out.result.disclaimer)
            .bind(Utc::now())
            .bind(meal_id)
            .execute(&mut *tx)
            .await?;

            sqlx::query("DELETE FROM meal_items WHERE meal_id = $1")
                .bind(meal_id)
                .execute(&mut *tx)
                .await?;

            for (idx, item) in out.result.items.iter().enumerate() {
                sqlx::query(
                    "INSERT INTO meal_items
                     (id, meal_id, sort_order, name_en, name_ta, is_mixed_dish, observed_components, portion_text, portion_uncertainty, confidence, is_uncertain, uncertainty_reason, categories, protein_g, carbs_g, fat_g, fibre_g, fruit_servings, vegetable_servings, is_user_corrected)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, false)",
                )
                .bind(Uuid::new_v4().to_string())
                .bind(meal_id)
                .bind(idx as i32)
                .bind(&item.name_en)
                .bind(&item.name_ta)
                .bind(item.is_mixed_dish)
                .bind(json!(&item.observed_components))
                .bind(&item.portion_text)
                .bind(&item.portion_uncertainty)
                .bind(item.confidence)
                .bind(item.is_uncertain)
                .bind(&item.uncertainty_reason)
                .bind(json!(&item.categories))
                .bind(item.protein_g)
                .bind(item.carbs_g)
                .bind(item.fat_g)
                .bind(item.fibre_g)
                .bind(item.fruit_servings)
                .bind(item.vegetable_servings)
                .execute(&mut *tx)
                .await?;
            }
            tx.commit().await?;
        }
        Err(err) => {
            let trimmed: String = err.chars().take(500).collect();
            sqlx::query(
                "UPDATE meals SET ai_status = 'failed', ai_error = $1, updated_at = $2 WHERE id = $3",
            )
            .bind(trimmed)
            .bind(Utc::now())
            .bind(meal_id)
            .execute(&state.db)
            .await?;
        }
    }
    Ok(())
}

fn spawn_sheets_sync(state: &AppState, meal_id: String) {
    if !state.settings.google_sheets_enabled {
        return;
    }
    let db = state.db.clone();
    let http = state.http.clone();
    let settings = state.settings.clone();
    tokio::spawn(async move {
        sync_meal_to_sheets(&db, &http, &settings, &meal_id).await;
    });
}

async fn upload_and_analyze_meal(
    State(state): State<AppState>,
    auth: AuthUser,
    mut multipart: Multipart,
) -> Result<(StatusCode, Json<MealOut>), AppError> {
    let mut photo_bytes: Option<Vec<u8>> = None;
    let mut meal_category: Option<String> = None;
    let mut user_notes = String::new();
    let mut recorded_at_raw: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::bad_request(format!("Invalid multipart payload: {e}")))?
    {
        match field.name() {
            Some("photo") => {
                let bytes = field
                    .bytes()
                    .await
                    .map_err(|e| AppError::bad_request(format!("Failed reading upload: {e}")))?;
                photo_bytes = Some(bytes.to_vec());
            }
            Some("meal_category") => {
                meal_category = Some(
                    field
                        .text()
                        .await
                        .map_err(|_| AppError::bad_request("Invalid meal_category"))?,
                );
            }
            Some("user_notes") => {
                user_notes = field.text().await.unwrap_or_default().trim().to_string();
            }
            Some("recorded_at") => {
                recorded_at_raw = field.text().await.ok();
            }
            _ => {}
        }
    }

    let category = meal_category
        .ok_or_else(|| AppError::bad_request("meal_category is required"))?;
    if !MEAL_CATEGORIES.contains(&category.as_str()) {
        return Err(AppError::bad_request("Invalid meal_category"));
    }
    let bytes = photo_bytes.ok_or_else(|| AppError::bad_request("photo file is required"))?;
    let recorded_utc = parse_recorded_at(recorded_at_raw.as_deref())?;
    let jpeg_bytes = normalize_to_jpeg(state.settings.max_upload_bytes, &bytes)?;
    let rel_photo_path =
        save_jpeg_bytes(&state.settings.upload_dir, &jpeg_bytes, recorded_utc).unwrap_or_default();

    let meal_id = Uuid::new_v4().to_string();
    let now = Utc::now();
    let disclaimer = "Photo-based nutrition values are approximate estimates and not medical advice.";

    sqlx::query(
        "INSERT INTO meals (id, user_id, recorded_at, meal_category, photo_path, photo_data, user_notes, ai_status, ai_model, ai_disclaimer, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', '', $8, $9, $9)",
    )
    .bind(&meal_id)
    .bind(&auth.user.id)
    .bind(recorded_utc)
    .bind(&category)
    .bind(&rel_photo_path)
    .bind(&jpeg_bytes)
    .bind(&user_notes)
    .bind(disclaimer)
    .bind(now)
    .execute(&state.db)
    .await?;

    apply_vision_and_persist(&state, &meal_id, &jpeg_bytes, &category, &user_notes).await?;
    spawn_sheets_sync(&state, meal_id.clone());

    let (meal, items) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    Ok((StatusCode::CREATED, Json(serialize_meal(meal, items))))
}

async fn list_meals(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<ListMealsQuery>,
) -> Result<Json<Vec<MealOut>>, AppError> {
    let tz = parse_tz(&state.settings.app_timezone);
    let target_uid = scoped_user_id(&auth.user, q.user_id.as_deref()).map(|s| s.to_string());
    let limit = q.limit.unwrap_or(50).clamp(1, 200);
    let offset = q.offset.unwrap_or(0).max(0);

    let (start_utc, end_utc): (Option<DateTime<Utc>>, Option<DateTime<Utc>>) =
        if let Some(d_str) = q.date.as_deref().filter(|s| !s.is_empty()) {
            let d = parse_date_str(d_str)?;
            let (s, e) = local_day_bounds_utc(d, tz);
            (Some(s), Some(e))
        } else if let Some(m_str) = q.month.as_deref().filter(|s| !s.is_empty()) {
            let (y, m) = parse_month_str(Some(m_str), &state)?;
            let (s, e, _) = local_month_bounds_utc(y, m, tz);
            (Some(s), Some(e))
        } else {
            (None, None)
        };

    if let Some(cat) = q.meal_category.as_deref().filter(|s| !s.is_empty()) {
        if !MEAL_CATEGORIES.contains(&cat) {
            return Err(AppError::bad_request("Invalid meal_category"));
        }
    }

    let meals_q = format!(
        "SELECT {MEAL_COLS} FROM meals
         WHERE ($1::text IS NULL OR user_id = $1)
           AND ($2::timestamptz IS NULL OR recorded_at >= $2)
           AND ($3::timestamptz IS NULL OR recorded_at < $3)
           AND ($4::text IS NULL OR meal_category = $4)
         ORDER BY recorded_at DESC
         LIMIT $5 OFFSET $6"
    );
    let meals: Vec<MealRow> = sqlx::query_as(&meals_q)
    .bind(target_uid.as_deref())
    .bind(start_utc)
    .bind(end_utc)
    .bind(q.meal_category.as_deref().filter(|s| !s.is_empty()))
    .bind(limit)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;

    if meals.is_empty() {
        return Ok(Json(Vec::new()));
    }

    let ids: Vec<String> = meals.iter().map(|m| m.id.clone()).collect();
    let items: Vec<MealItemRow> = sqlx::query_as(
        "SELECT * FROM meal_items WHERE meal_id = ANY($1) ORDER BY sort_order ASC",
    )
    .bind(&ids)
    .fetch_all(&state.db)
    .await?;

    let mut grouped: std::collections::HashMap<String, Vec<MealItemRow>> =
        std::collections::HashMap::new();
    for it in items {
        grouped.entry(it.meal_id.clone()).or_default().push(it);
    }

    let out = meals
        .into_iter()
        .map(|m| {
            let its = grouped.remove(&m.id).unwrap_or_default();
            serialize_meal(m, its)
        })
        .collect();
    Ok(Json(out))
}

async fn get_meal(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(meal_id): Path<String>,
) -> Result<Json<MealOut>, AppError> {
    let (meal, items) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    Ok(Json(serialize_meal(meal, items)))
}

async fn get_meal_photo(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(meal_id): Path<String>,
) -> Result<Response, AppError> {
    let (meal, _) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    let bytes = load_meal_photo_bytes(&state, &meal).await?;
    Ok((
        [
            (header::CONTENT_TYPE, HeaderValue::from_static("image/jpeg")),
            (
                header::CACHE_CONTROL,
                HeaderValue::from_static("private, max-age=3600"),
            ),
        ],
        Body::from(bytes),
    )
        .into_response())
}

async fn update_meal(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(meal_id): Path<String>,
    Json(payload): Json<MealUpdateRequest>,
) -> Result<Json<MealOut>, AppError> {
    let (meal, _) = load_meal_authorized(&state, &meal_id, &auth.user).await?;

    if let Some(ref cat) = payload.meal_category {
        if !MEAL_CATEGORIES.contains(&cat.as_str()) {
            return Err(AppError::bad_request("Invalid meal_category"));
        }
    }
    if let Some(ref items) = payload.items {
        for it in items {
            if it.name_en.trim().is_empty() {
                return Err(AppError::bad_request("Food item name_en cannot be empty"));
            }
            for cat in &it.categories {
                if !NUTRITION_CATEGORIES.contains(&cat.as_str()) {
                    return Err(AppError::bad_request(format!("Unsupported category: {cat}")));
                }
            }
        }
    }

    let next_cat = payload
        .meal_category
        .unwrap_or_else(|| meal.meal_category.clone());
    let next_rec = payload.recorded_at.unwrap_or(meal.recorded_at);
    let next_notes = payload
        .user_notes
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| meal.user_notes.clone());
    let next_status = if payload.items.is_some() {
        "corrected".to_string()
    } else {
        meal.ai_status.clone()
    };

    let mut tx = state.db.begin().await?;
    sqlx::query(
        "UPDATE meals
         SET meal_category = $1, recorded_at = $2, user_notes = $3, ai_status = $4, updated_at = $5
         WHERE id = $6",
    )
    .bind(&next_cat)
    .bind(next_rec)
    .bind(&next_notes)
    .bind(&next_status)
    .bind(Utc::now())
    .bind(&meal_id)
    .execute(&mut *tx)
    .await?;

    if let Some(items) = payload.items {
        sqlx::query("DELETE FROM meal_items WHERE meal_id = $1")
            .bind(&meal_id)
            .execute(&mut *tx)
            .await?;
        for (idx, it) in items.into_iter().enumerate() {
            let unc = if matches!(it.portion_uncertainty.as_str(), "low" | "medium" | "high") {
                it.portion_uncertainty
            } else {
                "medium".to_string()
            };
            sqlx::query(
                "INSERT INTO meal_items
                 (id, meal_id, sort_order, name_en, name_ta, is_mixed_dish, observed_components, portion_text, portion_uncertainty, confidence, is_uncertain, uncertainty_reason, categories, protein_g, carbs_g, fat_g, fibre_g, fruit_servings, vegetable_servings, is_user_corrected)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)",
            )
            .bind(Uuid::new_v4().to_string())
            .bind(&meal_id)
            .bind(idx as i32)
            .bind(it.name_en.trim())
            .bind(it.name_ta.trim())
            .bind(it.is_mixed_dish)
            .bind(json!(it.observed_components))
            .bind(it.portion_text.trim())
            .bind(unc)
            .bind(it.confidence)
            .bind(it.is_uncertain)
            .bind(it.uncertainty_reason.trim())
            .bind(json!(it.categories))
            .bind(it.protein_g)
            .bind(it.carbs_g)
            .bind(it.fat_g)
            .bind(it.fibre_g)
            .bind(it.fruit_servings)
            .bind(it.vegetable_servings)
            .bind(it.is_user_corrected)
            .execute(&mut *tx)
            .await?;
        }
    }
    tx.commit().await?;
    spawn_sheets_sync(&state, meal_id.clone());

    let (updated, items) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    Ok(Json(serialize_meal(updated, items)))
}

async fn reanalyze_meal(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(meal_id): Path<String>,
) -> Result<Json<MealOut>, AppError> {
    let (meal, _) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    let bytes = load_meal_photo_bytes(&state, &meal).await?;
    apply_vision_and_persist(
        &state,
        &meal_id,
        &bytes,
        &meal.meal_category,
        &meal.user_notes,
    )
    .await?;
    spawn_sheets_sync(&state, meal_id.clone());

    let (updated, items) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    Ok(Json(serialize_meal(updated, items)))
}

async fn delete_meal(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(meal_id): Path<String>,
) -> Result<StatusCode, AppError> {
    let (meal, _) = load_meal_authorized(&state, &meal_id, &auth.user).await?;
    sqlx::query("DELETE FROM meals WHERE id = $1")
        .bind(&meal_id)
        .execute(&state.db)
        .await?;
    delete_photo_file(&state.settings.upload_dir, &meal.photo_path);

    if state.settings.google_sheets_enabled {
        let http = state.http.clone();
        let settings = state.settings.clone();
        tokio::spawn(async move {
            delete_meal_from_sheets(&http, &settings, &meal_id).await;
        });
    }

    Ok(StatusCode::NO_CONTENT)
}

async fn daily_analytics(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<DailyQuery>,
) -> Result<Json<crate::meals::analytics::DailyAnalytics>, AppError> {
    let tz = parse_tz(&state.settings.app_timezone);
    let day = match q.date.as_deref().filter(|s| !s.is_empty()) {
        Some(s) => parse_date_str(s)?,
        None => Utc::now().with_timezone(&tz).date_naive(),
    };
    let uid = scoped_user_id(&auth.user, q.user_id.as_deref());
    let data = get_daily_analytics(&state.db, day, tz, uid).await?;
    Ok(Json(data))
}

async fn weekly_analytics(
    State(state): State<AppState>,
    _: AdminUser,
    Query(q): Query<WeeklyQuery>,
) -> Result<Json<crate::meals::analytics::WeeklyAnalytics>, AppError> {
    let tz = parse_tz(&state.settings.app_timezone);
    let end = match q.end_date.as_deref().filter(|s| !s.is_empty()) {
        Some(s) => parse_date_str(s)?,
        None => Utc::now().with_timezone(&tz).date_naive(),
    };
    let data = get_weekly_analytics(&state.db, end, tz, q.user_id.as_deref()).await?;
    Ok(Json(data))
}

async fn monthly_analytics(
    State(state): State<AppState>,
    _: AdminUser,
    Query(q): Query<MonthlyQuery>,
) -> Result<Json<crate::meals::analytics::MonthlyAnalytics>, AppError> {
    let tz = parse_tz(&state.settings.app_timezone);
    let (year, month) = parse_month_str(q.month.as_deref(), &state)?;
    let data = get_monthly_analytics(&state.db, year, month, tz, q.user_id.as_deref()).await?;
    Ok(Json(data))
}

async fn download_monthly_pdf(
    State(state): State<AppState>,
    _: AdminUser,
    Query(q): Query<MonthlyQuery>,
) -> Result<Response, AppError> {
    let tz = parse_tz(&state.settings.app_timezone);
    let (year, month) = parse_month_str(q.month.as_deref(), &state)?;
    let report = get_monthly_analytics(&state.db, year, month, tz, q.user_id.as_deref()).await?;
    let pdf_bytes = build_monthly_pdf(&report, "Mother")
        .map_err(|e| AppError::internal(format!("PDF generation failed: {e}")))?;
    let disposition = format!("attachment; filename=\"foodtrack-report-{year:04}-{month:02}.pdf\"");
    Ok((
        [
            (header::CONTENT_TYPE, HeaderValue::from_static("application/pdf")),
            (
                header::CONTENT_DISPOSITION,
                HeaderValue::from_str(&disposition).unwrap(),
            ),
        ],
        Body::from(pdf_bytes),
    )
        .into_response())
}

async fn sheets_status(
    State(state): State<AppState>,
    _: AdminUser,
) -> Json<Value> {
    let has_creds = !state.settings.google_credentials_json.trim().is_empty()
        || state.settings.google_service_account_file.is_file();
    Json(json!({
        "enabled": state.settings.google_sheets_enabled,
        "spreadsheet_id": state.settings.google_sheets_spreadsheet_id,
        "worksheet_name": state.settings.google_sheets_worksheet_name,
        "credentials_file_present": has_creds,
    }))
}

async fn trigger_sheets_sync(
    State(state): State<AppState>,
    _: AdminUser,
) -> Json<Value> {
    Json(sync_all_pending_to_sheets(&state.db, &state.http, &state.settings).await)
}
