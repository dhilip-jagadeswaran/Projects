import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, JSON, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def utcnow() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime | None) -> datetime | None:
    """Normalize naive datetimes (such as from SQLite) to UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


JSONType = JSON().with_variant(JSONB(), "postgresql")

MEAL_CATEGORIES = (
    "breakfast",
    "lunch",
    "evening_snacks",
    "dinner",
    "other_snacks",
)

NUTRITION_CATEGORIES = (
    "protein_rich",
    "carbohydrate_rich",
    "fibre_rich",
    "fruits",
    "vegetables",
    "dairy",
    "fat_rich",
)


class User(Base):
    """Application user (mother or admin)."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # "mother" | "admin"
    preferred_lang: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    sessions: Mapped[list["UserSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    meals: Mapped[list["Meal"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class UserSession(Base):
    """Server-side revocable user session."""

    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    user: Mapped[User] = relationship(back_populates="sessions")


class Meal(Base):
    """Recorded meal with uploaded photograph and AI/corrected analysis."""

    __tablename__ = "meals"
    __table_args__ = (
        Index("ix_meals_recorded_at", "recorded_at"),
        Index("ix_meals_user_recorded", "user_id", "recorded_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    meal_category: Mapped[str] = mapped_column(String(32), nullable=False)
    photo_path: Mapped[str] = mapped_column(String(512), nullable=False)
    user_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    ai_status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    ai_model: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    ai_raw_json: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    ai_disclaimer: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="Photo-based nutrition values are approximate estimates and not medical advice.",
    )
    ai_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    sheets_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sheets_sync_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="meals")
    items: Mapped[list["MealItem"]] = relationship(
        back_populates="meal", cascade="all, delete-orphan", order_by="MealItem.sort_order"
    )


class MealItem(Base):
    """Individual food item or mixed dish inside a meal."""

    __tablename__ = "meal_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    meal_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sort_order: Mapped[int] = mapped_column(nullable=False, default=0)
    name_en: Mapped[str] = mapped_column(String(160), nullable=False)
    name_ta: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    is_mixed_dish: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    observed_components: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    portion_text: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    portion_uncertainty: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_uncertain: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    uncertainty_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    categories: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)

    protein_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    carbs_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    fat_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    fibre_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    fruit_servings: Mapped[float | None] = mapped_column(Float, nullable=True)
    vegetable_servings: Mapped[float | None] = mapped_column(Float, nullable=True)

    is_user_corrected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    meal: Mapped[Meal] = relationship(back_populates="items")
