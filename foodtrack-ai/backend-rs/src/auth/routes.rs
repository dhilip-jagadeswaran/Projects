use axum::{
    extract::{FromRequestParts, Path, State},
    http::{request::Parts, HeaderMap, StatusCode},
    routing::{get, patch, post},
    Json, Router,
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;

use crate::{
    auth::security::{
        generate_session_token, hash_password, hash_session_token, verify_password,
    },
    db::{SessionRow, UserRow},
    error::AppError,
    state::AppState,
};

#[derive(Serialize)]
pub struct UserOut {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub role: String,
    pub preferred_lang: String,
    pub is_active: bool,
}

impl From<UserRow> for UserOut {
    fn from(u: UserRow) -> Self {
        Self {
            id: u.id,
            username: u.username,
            display_name: u.display_name,
            role: u.role,
            preferred_lang: u.preferred_lang,
            is_active: u.is_active,
        }
    }
}

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct DevLoginRequest {
    pub role: String,
}

#[derive(Deserialize)]
pub struct UpdateLanguageRequest {
    pub preferred_lang: String,
}

#[derive(Deserialize)]
pub struct CreateUserRequest {
    pub username: String,
    pub display_name: String,
    pub role: String,
    #[serde(default = "default_lang")]
    pub preferred_lang: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct SignupRequest {
    pub username: String,
    pub display_name: String,
    #[serde(default = "default_lang")]
    pub preferred_lang: String,
    pub password: String,
    #[serde(default)]
    pub invite_code: String,
}

fn default_lang() -> String {
    "en".to_string()
}

#[derive(Deserialize)]
pub struct ResetPasswordRequest {
    pub password: String,
}

pub struct AuthUser {
    pub user: UserRow,
    pub session: SessionRow,
}

pub struct AdminUser(pub UserRow);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let jar = CookieJar::from_headers(&parts.headers);
        let raw_token = jar
            .get(&state.settings.cookie_name)
            .map(|c| c.value().to_string())
            .ok_or_else(|| AppError::unauthorized("Not authenticated"))?;

        let token_hash = hash_session_token(&raw_token, &state.settings.secret_key);
        let session: SessionRow = sqlx::query_as(
            "SELECT id, user_id, token_hash, expires_at, revoked_at, created_at
             FROM user_sessions WHERE token_hash = $1",
        )
        .bind(token_hash)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::unauthorized("Session expired or revoked"))?;

        if session.revoked_at.is_some() {
            return Err(AppError::unauthorized("Session expired or revoked"));
        }
        if session.expires_at <= Utc::now() {
            return Err(AppError::unauthorized("Session expired"));
        }

        let user: UserRow = sqlx::query_as(
            "SELECT id, username, display_name, role, preferred_lang, password_hash, is_active, created_at
             FROM users WHERE id = $1",
        )
        .bind(&session.user_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::forbidden("Account disabled"))?;

        if !user.is_active {
            return Err(AppError::forbidden("Account disabled"));
        }

        Ok(AuthUser { user, session })
    }
}

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth = AuthUser::from_request_parts(parts, state).await?;
        if auth.user.role != "admin" {
            return Err(AppError::forbidden("Admin access required"));
        }
        Ok(AdminUser(auth.user))
    }
}

async fn issue_session_cookie(
    state: &AppState,
    jar: CookieJar,
    user: &UserRow,
) -> Result<CookieJar, AppError> {
    let raw_token = generate_session_token();
    let token_hash = hash_session_token(&raw_token, &state.settings.secret_key);
    let now = Utc::now();
    let expires_at = now + Duration::hours(state.settings.session_ttl_hours);

    sqlx::query(
        "INSERT INTO user_sessions (id, user_id, token_hash, expires_at, revoked_at, created_at)
         VALUES ($1, $2, $3, $4, NULL, $5)",
    )
    .bind(Uuid::new_v4().to_string())
    .bind(&user.id)
    .bind(token_hash)
    .bind(expires_at)
    .bind(now)
    .execute(&state.db)
    .await?;

    let cookie = Cookie::build((state.settings.cookie_name.clone(), raw_token))
        .path("/")
        .http_only(true)
        .secure(state.settings.cookie_secure)
        .same_site(SameSite::Lax)
        .max_age(time_duration(state.settings.session_ttl_hours))
        .build();

    Ok(jar.add(cookie))
}

fn time_duration(hours: i64) -> time::Duration {
    time::Duration::hours(hours)
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/auth/dev-options", get(dev_options))
        .route("/api/auth/dev-login", post(dev_login))
        .route("/api/auth/signup", post(signup))
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
        .route("/api/auth/me/language", patch(update_language))
        .route("/api/auth/users", get(list_users).post(create_user))
        .route("/api/auth/users/{user_id}/reset-password", post(reset_password))
}

async fn dev_options(State(state): State<AppState>) -> Json<serde_json::Value> {
    Json(json!({
        "dev_quick_login": state.settings.app_env == "development",
        "invite_required": !state.settings.family_invite_code.is_empty(),
    }))
}

async fn dev_login(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(payload): Json<DevLoginRequest>,
) -> Result<(CookieJar, Json<UserOut>), AppError> {
    if state.settings.app_env != "development" {
        return Err(AppError::forbidden(
            "Dev quick login is disabled outside development mode",
        ));
    }
    if payload.role != "mother" && payload.role != "admin" {
        return Err(AppError::bad_request("Invalid role"));
    }
    let user: UserRow = sqlx::query_as(
        "SELECT id, username, display_name, role, preferred_lang, password_hash, is_active, created_at
         FROM users WHERE role = $1 AND is_active = true ORDER BY created_at ASC LIMIT 1",
    )
    .bind(&payload.role)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::not_found("No active user for role"))?;

    let jar = issue_session_cookie(&state, jar, &user).await?;
    Ok((jar, Json(user.into())))
}

async fn signup(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(payload): Json<SignupRequest>,
) -> Result<(StatusCode, CookieJar, Json<UserOut>), AppError> {
    if !state.settings.family_invite_code.is_empty()
        && payload.invite_code.trim() != state.settings.family_invite_code
    {
        return Err(AppError::forbidden("Invalid family invite code"));
    }
    let username = payload.username.trim();
    if username.len() < 2 || username.len() > 64 {
        return Err(AppError::bad_request("Username must be 2-64 characters"));
    }
    let display_name = payload.display_name.trim();
    if display_name.is_empty() || display_name.len() > 120 {
        return Err(AppError::bad_request("Display name is required"));
    }
    if payload.preferred_lang != "en" && payload.preferred_lang != "ta" {
        return Err(AppError::bad_request("preferred_lang must be 'en' or 'ta'"));
    }
    if payload.password.len() < 6 || payload.password.len() > 128 {
        return Err(AppError::bad_request("Password must be at least 6 characters"));
    }

    let existing: Option<String> = sqlx::query_scalar("SELECT id FROM users WHERE username = $1")
        .bind(username)
        .fetch_optional(&state.db)
        .await?;
    if existing.is_some() {
        return Err(AppError::conflict("Username already exists"));
    }

    let pw_hash = hash_password(&payload.password)
        .map_err(|e| AppError::internal(format!("Hashing error: {e}")))?;

    // Family self-signup always creates a non-admin ("mother"/family) account.
    let created: UserRow = sqlx::query_as(
        "INSERT INTO users (id, username, display_name, role, preferred_lang, password_hash, is_active, created_at)
         VALUES ($1, $2, $3, 'mother', $4, $5, true, $6)
         RETURNING id, username, display_name, role, preferred_lang, password_hash, is_active, created_at",
    )
    .bind(Uuid::new_v4().to_string())
    .bind(username)
    .bind(display_name)
    .bind(&payload.preferred_lang)
    .bind(pw_hash)
    .bind(Utc::now())
    .fetch_one(&state.db)
    .await?;

    let jar = issue_session_cookie(&state, jar, &created).await?;
    Ok((StatusCode::CREATED, jar, Json(created.into())))
}

async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(payload): Json<LoginRequest>,
) -> Result<(CookieJar, Json<UserOut>), AppError> {
    let username = payload.username.trim();
    if username.is_empty() || payload.password.is_empty() {
        return Err(AppError::bad_request("Username and password required"));
    }
    let ip = headers
        .get("x-forwarded-for")
        .or_else(|| headers.get("x-real-ip"))
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "local".to_string());
    let rate_key = format!("{ip}:{}", username.to_ascii_lowercase());

    if state.rate_limiter.is_blocked(&rate_key) {
        return Err(AppError::too_many_requests(
            "Too many failed login attempts. Please wait a few minutes.",
        ));
    }

    let user: Option<UserRow> = sqlx::query_as(
        "SELECT id, username, display_name, role, preferred_lang, password_hash, is_active, created_at
         FROM users WHERE username = $1",
    )
    .bind(username)
    .fetch_optional(&state.db)
    .await?;

    let Some(user) = user else {
        state.rate_limiter.record_failure(&rate_key);
        return Err(AppError::unauthorized("Invalid credentials"));
    };

    if !verify_password(&payload.password, &user.password_hash) {
        state.rate_limiter.record_failure(&rate_key);
        return Err(AppError::unauthorized("Invalid credentials"));
    }

    if !user.is_active {
        return Err(AppError::forbidden("Account disabled"));
    }

    state.rate_limiter.clear(&rate_key);
    let jar = issue_session_cookie(&state, jar, &user).await?;
    Ok((jar, Json(user.into())))
}

async fn logout(
    State(state): State<AppState>,
    auth: AuthUser,
    jar: CookieJar,
) -> Result<(CookieJar, Json<serde_json::Value>), AppError> {
    sqlx::query("UPDATE user_sessions SET revoked_at = $1 WHERE id = $2")
        .bind(Utc::now())
        .bind(&auth.session.id)
        .execute(&state.db)
        .await?;

    let removal = Cookie::build((state.settings.cookie_name.clone(), ""))
        .path("/")
        .build();
    Ok((jar.remove(removal), Json(json!({ "status": "logged_out" }))))
}

async fn me(auth: AuthUser) -> Json<UserOut> {
    Json(auth.user.into())
}

async fn update_language(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<UpdateLanguageRequest>,
) -> Result<Json<UserOut>, AppError> {
    if payload.preferred_lang != "en" && payload.preferred_lang != "ta" {
        return Err(AppError::bad_request("preferred_lang must be 'en' or 'ta'"));
    }
    let updated: UserRow = sqlx::query_as(
        "UPDATE users SET preferred_lang = $1 WHERE id = $2
         RETURNING id, username, display_name, role, preferred_lang, password_hash, is_active, created_at",
    )
    .bind(&payload.preferred_lang)
    .bind(&auth.user.id)
    .fetch_one(&state.db)
    .await?;
    Ok(Json(updated.into()))
}

async fn list_users(
    State(state): State<AppState>,
    _: AdminUser,
) -> Result<Json<Vec<UserOut>>, AppError> {
    let users: Vec<UserRow> = sqlx::query_as(
        "SELECT id, username, display_name, role, preferred_lang, password_hash, is_active, created_at
         FROM users ORDER BY created_at ASC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(users.into_iter().map(Into::into).collect()))
}

async fn create_user(
    State(state): State<AppState>,
    _: AdminUser,
    Json(payload): Json<CreateUserRequest>,
) -> Result<(StatusCode, Json<UserOut>), AppError> {
    let username = payload.username.trim();
    if username.len() < 2 || username.len() > 64 {
        return Err(AppError::bad_request("Invalid username length"));
    }
    if payload.role != "mother" && payload.role != "admin" {
        return Err(AppError::bad_request("Invalid role"));
    }
    if payload.preferred_lang != "en" && payload.preferred_lang != "ta" {
        return Err(AppError::bad_request("Invalid preferred_lang"));
    }
    if payload.password.len() < 8 {
        return Err(AppError::bad_request("Password must be at least 8 characters"));
    }

    let existing: Option<String> = sqlx::query_scalar("SELECT id FROM users WHERE username = $1")
        .bind(username)
        .fetch_optional(&state.db)
        .await?;
    if existing.is_some() {
        return Err(AppError::conflict("Username already exists"));
    }

    let pw_hash = hash_password(&payload.password)
        .map_err(|e| AppError::internal(format!("Hashing error: {e}")))?;

    let created: UserRow = sqlx::query_as(
        "INSERT INTO users (id, username, display_name, role, preferred_lang, password_hash, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, $7)
         RETURNING id, username, display_name, role, preferred_lang, password_hash, is_active, created_at",
    )
    .bind(Uuid::new_v4().to_string())
    .bind(username)
    .bind(payload.display_name.trim())
    .bind(&payload.role)
    .bind(&payload.preferred_lang)
    .bind(pw_hash)
    .bind(Utc::now())
    .fetch_one(&state.db)
    .await?;

    Ok((StatusCode::CREATED, Json(created.into())))
}

async fn reset_password(
    State(state): State<AppState>,
    _: AdminUser,
    Path(user_id): Path<String>,
    Json(payload): Json<ResetPasswordRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    if payload.password.len() < 8 {
        return Err(AppError::bad_request("Password must be at least 8 characters"));
    }
    let exists: Option<String> = sqlx::query_scalar("SELECT id FROM users WHERE id = $1")
        .bind(&user_id)
        .fetch_optional(&state.db)
        .await?;
    if exists.is_none() {
        return Err(AppError::not_found("User not found"));
    }

    let pw_hash = hash_password(&payload.password)
        .map_err(|e| AppError::internal(format!("Hashing error: {e}")))?;

    sqlx::query("UPDATE users SET password_hash = $1 WHERE id = $2")
        .bind(pw_hash)
        .bind(&user_id)
        .execute(&state.db)
        .await?;

    sqlx::query(
        "UPDATE user_sessions SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL",
    )
    .bind(Utc::now())
    .bind(&user_id)
    .execute(&state.db)
    .await?;

    Ok(Json(json!({ "status": "password_reset" })))
}
