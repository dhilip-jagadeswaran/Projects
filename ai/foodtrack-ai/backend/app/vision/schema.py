import json
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.db.models import NUTRITION_CATEGORIES

CATEGORY_ALIASES = {
    "protein-rich": "protein_rich",
    "protein rich": "protein_rich",
    "protein": "protein_rich",
    "carbohydrate-rich": "carbohydrate_rich",
    "carbohydrate rich": "carbohydrate_rich",
    "carbs": "carbohydrate_rich",
    "fibre-rich": "fibre_rich",
    "fiber-rich": "fibre_rich",
    "fibre rich": "fibre_rich",
    "fiber rich": "fibre_rich",
    "fruit": "fruits",
    "fruits": "fruits",
    "vegetable": "vegetables",
    "vegetables": "vegetables",
    "dairy": "dairy",
    "fat-rich": "fat_rich",
    "fat rich": "fat_rich",
    "fat-rich foods": "fat_rich",
}


class VisionFoodItem(BaseModel):
    """Validated structure for one identified food item from AI vision."""

    name_en: str = Field(min_length=1, max_length=160)
    name_ta: str = Field(default="", max_length=160)
    is_mixed_dish: bool = False
    observed_components: list[str] = Field(default_factory=list)
    portion_text: str = Field(default="1 serving (visual estimate)", max_length=160)
    portion_uncertainty: Literal["low", "medium", "high"] = "medium"
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    is_uncertain: bool = False
    uncertainty_reason: str = Field(default="", max_length=500)
    categories: list[str] = Field(default_factory=list)

    protein_g: float | None = Field(default=None, ge=0.0, le=500.0)
    carbs_g: float | None = Field(default=None, ge=0.0, le=1000.0)
    fat_g: float | None = Field(default=None, ge=0.0, le=500.0)
    fibre_g: float | None = Field(default=None, ge=0.0, le=200.0)
    fruit_servings: float | None = Field(default=None, ge=0.0, le=20.0)
    vegetable_servings: float | None = Field(default=None, ge=0.0, le=20.0)

    @field_validator("categories", mode="before")
    @classmethod
    def normalize_categories(cls, value: object) -> list[str]:
        if not isinstance(value, list):
            return []
        normalized: list[str] = []
        for raw in value:
            key = str(raw).strip().lower()
            mapped = CATEGORY_ALIASES.get(key, key)
            if mapped in NUTRITION_CATEGORIES and mapped not in normalized:
                normalized.append(mapped)
        return normalized

    @field_validator("observed_components", mode="before")
    @classmethod
    def normalize_components(cls, value: object) -> list[str]:
        if not isinstance(value, list):
            return []
        return [str(v).strip() for v in value if str(v).strip()][:15]


class VisionAnalysisResult(BaseModel):
    """Top-level structured output returned by a vision provider."""

    items: list[VisionFoodItem] = Field(default_factory=list)
    overall_notes: str = ""
    disclaimer: str = (
        "Photo-based nutrition values are approximate estimates based only on visible food "
        "and cannot measure hidden oils, salt, or exact weights."
    )


def parse_vision_json(raw_text: str) -> VisionAnalysisResult:
    """Extract and validate structured JSON from raw model text output."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL | re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    else:
        brace_start = cleaned.find("{")
        brace_end = cleaned.rfind("}")
        if brace_start != -1 and brace_end > brace_start:
            cleaned = cleaned[brace_start : brace_end + 1]

    data = json.loads(cleaned)
    result = VisionAnalysisResult.model_validate(data)
    for item in result.items:
        if item.confidence < 0.65 and not item.is_uncertain:
            item.is_uncertain = True
            if not item.uncertainty_reason:
                item.uncertainty_reason = "Low visual confidence; please review."
    return result
