from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.db.models import MEAL_CATEGORIES, NUTRITION_CATEGORIES


MealCategory = Literal["breakfast", "lunch", "evening_snacks", "dinner", "other_snacks"]
PortionUncertainty = Literal["low", "medium", "high"]


class MealItemIn(BaseModel):
    id: str | None = None
    name_en: str = Field(min_length=1, max_length=160)
    name_ta: str = Field(default="", max_length=160)
    is_mixed_dish: bool = False
    observed_components: list[str] = Field(default_factory=list)
    portion_text: str = Field(default="", max_length=160)
    portion_uncertainty: PortionUncertainty = "medium"
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    is_uncertain: bool = False
    uncertainty_reason: str = Field(default="", max_length=500)
    categories: list[str] = Field(default_factory=list)

    protein_g: float | None = Field(default=None, ge=0.0, le=500.0)
    carbs_g: float | None = Field(default=None, ge=0.0, le=1000.0)
    fat_g: float | None = Field(default=None, ge=0.0, le=500.0)
    fibre_g: float | None = Field(default=None, ge=0.0, le=200.0)
    fruit_servings: float | None = Field(default=None, ge=0.0, le=20.0)
    vegetable_servings: float | None = Field(default=None, ge=0.0, le=20.0)
    is_user_corrected: bool = True

    @field_validator("categories")
    @classmethod
    def validate_categories(cls, value: list[str]) -> list[str]:
        invalid = [cat for cat in value if cat not in NUTRITION_CATEGORIES]
        if invalid:
            raise ValueError(f"Unsupported categories: {invalid}")
        return list(dict.fromkeys(value))


class MealItemOut(BaseModel):
    id: str
    sort_order: int
    name_en: str
    name_ta: str
    is_mixed_dish: bool
    observed_components: list[str]
    portion_text: str
    portion_uncertainty: str
    confidence: float | None
    is_uncertain: bool
    uncertainty_reason: str
    categories: list[str]
    protein_g: float | None
    carbs_g: float | None
    fat_g: float | None
    fibre_g: float | None
    fruit_servings: float | None
    vegetable_servings: float | None
    is_user_corrected: bool

    model_config = {"from_attributes": True}


class MealUpdateRequest(BaseModel):
    meal_category: MealCategory | None = None
    recorded_at: datetime | None = None
    user_notes: str | None = Field(default=None, max_length=2000)
    items: list[MealItemIn] | None = None


class MealTotalsOut(BaseModel):
    protein_g: float
    carbs_g: float
    fat_g: float
    fibre_g: float
    fruit_servings: float
    vegetable_servings: float
    items_with_missing_nutrition: int


class MealOut(BaseModel):
    id: str
    user_id: str
    recorded_at: datetime
    meal_category: str
    photo_url: str
    user_notes: str
    ai_status: str
    ai_model: str
    ai_disclaimer: str
    ai_error: str | None
    sheets_synced_at: datetime | None
    sheets_sync_error: str | None
    created_at: datetime
    updated_at: datetime
    items: list[MealItemOut]
    totals: MealTotalsOut


def validate_meal_category(category: str) -> str:
    if category not in MEAL_CATEGORIES:
        raise ValueError(f"Invalid meal category '{category}'. Expected one of {MEAL_CATEGORIES}")
    return category
