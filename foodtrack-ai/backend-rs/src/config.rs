use std::{env, path::PathBuf};

#[derive(Clone, Debug)]
pub struct Settings {
    pub app_env: String,
    pub app_timezone: String,
    pub secret_key: String,
    pub cookie_name: String,
    pub cookie_secure: bool,
    pub session_ttl_hours: i64,
    pub allowed_origins: Vec<String>,

    pub database_url: String,
    pub upload_dir: PathBuf,
    pub max_upload_bytes: usize,

    pub vision_provider: String,
    pub ollama_base_url: String,
    pub ollama_model: String,
    pub ollama_api_key: String,
    pub ollama_timeout_seconds: u64,

    pub gemini_api_key: String,
    pub gemini_model: String,
    pub gemini_fallback_model: String,
    pub gemini_timeout_seconds: u64,

    pub openai_compat_base_url: String,
    pub openai_compat_api_key: String,
    pub openai_compat_model: String,

    pub google_sheets_enabled: bool,
    pub google_sheets_spreadsheet_id: String,
    pub google_sheets_worksheet_name: String,
    pub google_service_account_file: PathBuf,
    pub google_credentials_json: String,

    pub family_invite_code: String,

    pub mother_username: String,
    pub mother_display_name: String,
    pub mother_password: String,
    pub admin_username: String,
    pub admin_display_name: String,
    pub admin_password: String,

    pub port: u16,
    pub static_dir: PathBuf,
}

fn env_or(key: &str, default: &str) -> String {
    env::var(key).unwrap_or_else(|_| default.to_string())
}

fn env_bool(key: &str, default: bool) -> bool {
    match env::var(key) {
        Ok(v) => matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes"),
        Err(_) => default,
    }
}

pub fn normalize_pg_url(raw: &str) -> String {
    let base = if let Some(rest) = raw.strip_prefix("postgresql+psycopg://") {
        format!("postgres://{rest}")
    } else {
        raw.to_string()
    };

    // Strip libpq-only query params like channel_binding that sqlx-postgres does not expect
    if let Some((prefix, query)) = base.split_once('?') {
        let kept: Vec<&str> = query
            .split('&')
            .filter(|kv| !kv.is_empty() && !kv.starts_with("channel_binding="))
            .collect();
        if kept.is_empty() {
            prefix.to_string()
        } else {
            format!("{prefix}?{}", kept.join("&"))
        }
    } else {
        base
    }
}

impl Settings {
    pub fn from_env() -> Self {
        let _ = dotenvy::dotenv();

        let allowed_raw = env_or(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://localhost:3000,http://localhost:8080",
        );
        let allowed_origins = allowed_raw
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let raw_db = env_or(
            "DATABASE_URL",
            "postgres://foodtrack:foodtrack_dev_password@localhost:5432/foodtrack",
        );

        Self {
            app_env: env_or("APP_ENV", "development").to_ascii_lowercase(),
            app_timezone: env_or("APP_TIMEZONE", "Asia/Kolkata"),
            secret_key: env_or("SECRET_KEY", "dev-insecure-secret-key-change-me"),
            cookie_name: env_or("COOKIE_NAME", "foodtrack_session"),
            cookie_secure: env_bool("COOKIE_SECURE", false),
            session_ttl_hours: env_or("SESSION_TTL_HOURS", "720").parse().unwrap_or(720),
            allowed_origins,

            database_url: normalize_pg_url(&raw_db),
            upload_dir: PathBuf::from(env_or("UPLOAD_DIR", "./data/uploads")),
            max_upload_bytes: env_or("MAX_UPLOAD_BYTES", "10485760")
                .parse()
                .unwrap_or(10 * 1024 * 1024),

            vision_provider: env_or("VISION_PROVIDER", "ollama").to_ascii_lowercase(),
            ollama_base_url: env_or("OLLAMA_BASE_URL", "http://localhost:11434"),
            ollama_model: env_or("OLLAMA_MODEL", "qwen3-vl:8b"),
            ollama_api_key: env_or("OLLAMA_API_KEY", ""),
            ollama_timeout_seconds: env_or("OLLAMA_TIMEOUT_SECONDS", "90").parse().unwrap_or(90),

            gemini_api_key: env_or("GEMINI_API_KEY", ""),
            gemini_model: env_or("GEMINI_MODEL", "gemini-flash-lite-latest"),
            gemini_fallback_model: env_or("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash-lite"),
            gemini_timeout_seconds: env_or("GEMINI_TIMEOUT_SECONDS", "15").parse().unwrap_or(15),

            openai_compat_base_url: env_or(
                "OPENAI_COMPAT_BASE_URL",
                "https://api.groq.com/openai/v1",
            ),
            openai_compat_api_key: env_or("OPENAI_COMPAT_API_KEY", ""),
            openai_compat_model: env_or(
                "OPENAI_COMPAT_MODEL",
                "meta-llama/llama-4-scout-17b-16e-instruct",
            ),

            google_sheets_enabled: env_bool("GOOGLE_SHEETS_ENABLED", false),
            google_sheets_spreadsheet_id: env_or("GOOGLE_SHEETS_SPREADSHEET_ID", ""),
            google_sheets_worksheet_name: env_or("GOOGLE_SHEETS_WORKSHEET_NAME", "Meals"),
            google_service_account_file: PathBuf::from(env_or(
                "GOOGLE_SERVICE_ACCOUNT_FILE",
                "/app/secrets/google-service-account.json",
            )),
            google_credentials_json: env_or("GOOGLE_CREDENTIALS_JSON", ""),

            family_invite_code: env_or("FAMILY_INVITE_CODE", ""),

            mother_username: env_or("MOTHER_USERNAME", "amma"),
            mother_display_name: env_or("MOTHER_DISPLAY_NAME", "Amma"),
            mother_password: env_or("MOTHER_PASSWORD", ""),
            admin_username: env_or("ADMIN_USERNAME", "admin"),
            admin_display_name: env_or("ADMIN_DISPLAY_NAME", "Admin"),
            admin_password: env_or("ADMIN_PASSWORD", ""),

            port: env_or("PORT", "8000").parse().unwrap_or(8000),
            static_dir: PathBuf::from(env_or("STATIC_DIR", "./static_dist")),
        }
    }
}
