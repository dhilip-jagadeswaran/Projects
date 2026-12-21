from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "production", "test"] = "development"
    app_timezone: str = "Asia/Kolkata"
    secret_key: str = "dev-insecure-secret-key-change-me"
    cookie_name: str = "foodtrack_session"
    cookie_secure: bool = False
    session_ttl_hours: int = 24 * 30  # 30 days for mother's phone convenience
    allowed_origins: str | list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:8080",
    ]

    database_url: str = "postgresql+psycopg://foodtrack:foodtrack_dev_password@localhost:5432/foodtrack"

    upload_dir: Path = Path("./data/uploads")
    max_upload_bytes: int = 10 * 1024 * 1024

    vision_provider: Literal["ollama", "gemini", "openai_compat", "mock"] = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3-vl:8b"
    ollama_api_key: str = ""
    ollama_timeout_seconds: float = 90.0

    gemini_api_key: str = ""
    gemini_model: str = "gemini-flash-lite-latest"
    gemini_fallback_model: str = "gemini-2.5-flash-lite"
    gemini_timeout_seconds: float = 15.0

    openai_compat_base_url: str = "https://api.groq.com/openai/v1"
    openai_compat_api_key: str = ""
    openai_compat_model: str = "meta-llama/llama-4-scout-17b-16e-instruct"

    google_sheets_enabled: bool = False
    google_sheets_spreadsheet_id: str = ""
    google_sheets_worksheet_name: str = "Meals"
    google_service_account_file: Path = Path("/app/secrets/google-service-account.json")

    # Optional bootstrap credentials for CLI
    mother_username: str = "amma"
    mother_display_name: str = "Amma"
    mother_password: str = ""
    admin_username: str = "admin"
    admin_display_name: str = "Admin"
    admin_password: str = ""

    @field_validator("allowed_origins", mode="after")
    @classmethod
    def parse_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
