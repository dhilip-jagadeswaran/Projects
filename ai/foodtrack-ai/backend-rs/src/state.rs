use sqlx::PgPool;

use crate::{auth::security::LoginRateLimiter, config::Settings};

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub settings: Settings,
    pub rate_limiter: LoginRateLimiter,
    pub http: reqwest::Client,
}
