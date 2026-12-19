use chrono::{DateTime, Utc};
use sqlx::{postgres::PgPoolOptions, PgPool};
use uuid::Uuid;

use crate::{auth::security::hash_password, config::Settings};

pub const MEAL_COLS: &str = "id, user_id, recorded_at, meal_category, photo_path, user_notes, ai_status, ai_model, ai_raw_json, ai_disclaimer, ai_error, sheets_synced_at, sheets_sync_error, created_at, updated_at";

pub const MEAL_CATEGORIES: &[&str] = &[
    "breakfast",
    "lunch",
    "evening_snacks",
    "dinner",
    "other_snacks",
];

pub const NUTRITION_CATEGORIES: &[&str] = &[
    "protein_rich",
    "carbohydrate_rich",
    "fibre_rich",
    "fruits",
    "vegetables",
    "dairy",
    "fat_rich",
];

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct UserRow {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub role: String,
    pub preferred_lang: String,
    pub password_hash: String,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct SessionRow {
    pub id: String,
    pub user_id: String,
    pub token_hash: String,
    pub expires_at: DateTime<Utc>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct MealRow {
    pub id: String,
    pub user_id: String,
    pub recorded_at: DateTime<Utc>,
    pub meal_category: String,
    pub photo_path: String,
    pub user_notes: String,
    pub ai_status: String,
    pub ai_model: String,
    pub ai_raw_json: Option<serde_json::Value>,
    pub ai_disclaimer: String,
    pub ai_error: Option<String>,
    pub sheets_synced_at: Option<DateTime<Utc>>,
    pub sheets_sync_error: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct MealItemRow {
    pub id: String,
    pub meal_id: String,
    pub sort_order: i32,
    pub name_en: String,
    pub name_ta: String,
    pub is_mixed_dish: bool,
    pub observed_components: serde_json::Value,
    pub portion_text: String,
    pub portion_uncertainty: String,
    pub confidence: Option<f64>,
    pub is_uncertain: bool,
    pub uncertainty_reason: String,
    pub categories: serde_json::Value,
    pub protein_g: Option<f64>,
    pub carbs_g: Option<f64>,
    pub fat_g: Option<f64>,
    pub fibre_g: Option<f64>,
    pub fruit_servings: Option<f64>,
    pub vegetable_servings: Option<f64>,
    pub is_user_corrected: bool,
}

pub async fn connect_and_migrate(database_url: &str) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(database_url)
        .await?;
    ensure_schema(&pool).await?;
    Ok(pool)
}

pub async fn ensure_schema(pool: &PgPool) -> Result<(), sqlx::Error> {
    let statements = [
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id VARCHAR(36) PRIMARY KEY,
            username VARCHAR(64) NOT NULL,
            display_name VARCHAR(120) NOT NULL,
            role VARCHAR(16) NOT NULL,
            preferred_lang VARCHAR(8) NOT NULL DEFAULT 'en',
            password_hash VARCHAR(255) NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ NOT NULL
        )
        "#,
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)",
        r#"
        CREATE TABLE IF NOT EXISTS user_sessions (
            id VARCHAR(36) PRIMARY KEY,
            user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash VARCHAR(128) NOT NULL,
            expires_at TIMESTAMPTZ NOT NULL,
            revoked_at TIMESTAMPTZ NULL,
            created_at TIMESTAMPTZ NOT NULL
        )
        "#,
        "CREATE INDEX IF NOT EXISTS ix_user_sessions_user_id ON user_sessions (user_id)",
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_user_sessions_token_hash ON user_sessions (token_hash)",
        r#"
        CREATE TABLE IF NOT EXISTS meals (
            id VARCHAR(36) PRIMARY KEY,
            user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recorded_at TIMESTAMPTZ NOT NULL,
            meal_category VARCHAR(32) NOT NULL,
            photo_path VARCHAR(512) NOT NULL,
            user_notes TEXT NOT NULL DEFAULT '',
            ai_status VARCHAR(32) NOT NULL DEFAULT 'pending',
            ai_model VARCHAR(128) NOT NULL DEFAULT '',
            ai_raw_json JSONB NULL,
            ai_disclaimer TEXT NOT NULL,
            ai_error TEXT NULL,
            sheets_synced_at TIMESTAMPTZ NULL,
            sheets_sync_error TEXT NULL,
            created_at TIMESTAMPTZ NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL
        )
        "#,
        "CREATE INDEX IF NOT EXISTS ix_meals_recorded_at ON meals (recorded_at)",
        "CREATE INDEX IF NOT EXISTS ix_meals_user_recorded ON meals (user_id, recorded_at)",
        "ALTER TABLE meals ADD COLUMN IF NOT EXISTS photo_data BYTEA NULL",
        r#"
        CREATE TABLE IF NOT EXISTS meal_items (
            id VARCHAR(36) PRIMARY KEY,
            meal_id VARCHAR(36) NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
            sort_order INTEGER NOT NULL DEFAULT 0,
            name_en VARCHAR(160) NOT NULL,
            name_ta VARCHAR(160) NOT NULL DEFAULT '',
            is_mixed_dish BOOLEAN NOT NULL DEFAULT false,
            observed_components JSONB NOT NULL DEFAULT '[]'::jsonb,
            portion_text VARCHAR(160) NOT NULL DEFAULT '',
            portion_uncertainty VARCHAR(16) NOT NULL DEFAULT 'medium',
            confidence DOUBLE PRECISION NULL,
            is_uncertain BOOLEAN NOT NULL DEFAULT false,
            uncertainty_reason TEXT NOT NULL DEFAULT '',
            categories JSONB NOT NULL DEFAULT '[]'::jsonb,
            protein_g DOUBLE PRECISION NULL,
            carbs_g DOUBLE PRECISION NULL,
            fat_g DOUBLE PRECISION NULL,
            fibre_g DOUBLE PRECISION NULL,
            fruit_servings DOUBLE PRECISION NULL,
            vegetable_servings DOUBLE PRECISION NULL,
            is_user_corrected BOOLEAN NOT NULL DEFAULT false
        )
        "#,
        "CREATE INDEX IF NOT EXISTS ix_meal_items_meal_id ON meal_items (meal_id)",
    ];

    for sql in statements {
        sqlx::query(sql).execute(pool).await?;
    }
    Ok(())
}

pub async fn bootstrap_users(pool: &PgPool, settings: &Settings) -> Result<(), sqlx::Error> {
    let accounts = [
        (
            &settings.mother_username,
            &settings.mother_display_name,
            "mother",
            "ta",
            &settings.mother_password,
        ),
        (
            &settings.admin_username,
            &settings.admin_display_name,
            "admin",
            "en",
            &settings.admin_password,
        ),
    ];

    for (username, display_name, role, lang, password) in accounts {
        if password.is_empty() {
            tracing::warn!("Skipping '{username}' ({role}): password env var is empty.");
            continue;
        }
        let exists: Option<String> = sqlx::query_scalar("SELECT id FROM users WHERE username = $1")
            .bind(username)
            .fetch_optional(pool)
            .await?;
        if exists.is_some() {
            tracing::info!("User '{username}' already exists.");
            continue;
        }
        let pw_hash = hash_password(password).expect("argon2 hash failed");
        sqlx::query(
            "INSERT INTO users (id, username, display_name, role, preferred_lang, password_hash, is_active, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, true, $7)",
        )
        .bind(Uuid::new_v4().to_string())
        .bind(username)
        .bind(display_name)
        .bind(role)
        .bind(lang)
        .bind(pw_hash)
        .bind(Utc::now())
        .execute(pool)
        .await?;
        tracing::info!("Created {role} user '{username}'.");
    }
    Ok(())
}
