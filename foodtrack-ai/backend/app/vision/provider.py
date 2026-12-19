import base64
from pathlib import Path
from typing import Protocol

import httpx

from app.config import get_settings
from app.vision.prompts import SOUTH_INDIAN_SYSTEM_PROMPT
from app.vision.schema import VisionAnalysisResult, VisionFoodItem, parse_vision_json


class VisionProviderError(RuntimeError):
    """Raised when the vision provider cannot return a valid analysis."""


class VisionProvider(Protocol):
    model_name: str

    def analyze_image(self, image_path: Path, meal_category: str, user_notes: str = "") -> VisionAnalysisResult:
        ...


def _build_user_prompt(meal_category: str, user_notes: str) -> str:
    return (
        f"Meal category selected by user: {meal_category}.\n"
        f"User notes: {user_notes or 'None'}.\n"
        "Identify visible food items accurately regardless of meal time and return strictly valid JSON."
    )


def _encode_image_b64(image_path: Path) -> str:
    return base64.b64encode(image_path.read_bytes()).decode("ascii")


class OllamaVisionProvider:
    """Vision provider calling Ollama's /api/chat endpoint with structured JSON prompt."""

    def __init__(
        self,
        base_url: str,
        model_name: str,
        api_key: str = "",
        timeout_seconds: float = 90.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.model_name = model_name
        self.api_key = api_key
        self.timeout_seconds = timeout_seconds

    def analyze_image(
        self, image_path: Path, meal_category: str, user_notes: str = ""
    ) -> VisionAnalysisResult:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        payload = {
            "model": self.model_name,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0.1},
            "messages": [
                {"role": "system", "content": SOUTH_INDIAN_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": _build_user_prompt(meal_category, user_notes),
                    "images": [_encode_image_b64(image_path)],
                },
            ],
        }

        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(f"{self.base_url}/api/chat", json=payload, headers=headers)
                resp.raise_for_status()
                body = resp.json()
        except Exception as exc:
            raise VisionProviderError(f"Ollama request failed: {exc}") from exc

        content = body.get("message", {}).get("content", "")
        if not content:
            raise VisionProviderError("Ollama returned an empty response")

        try:
            return parse_vision_json(content)
        except Exception as exc:
            raise VisionProviderError(f"Invalid structured JSON from Ollama: {exc}") from exc


class GeminiVisionProvider:
    """Vision provider calling Google Gemini REST API (free-tier cloud compatible)."""

    def __init__(
        self,
        api_key: str,
        model_name: str,
        fallback_model: str = "gemini-flash-lite-latest",
        timeout_seconds: float = 60.0,
    ) -> None:
        if not api_key:
            raise VisionProviderError("GEMINI_API_KEY is not configured")
        self.api_key = api_key
        self.model_name = model_name
        self.fallback_model = fallback_model
        self.timeout_seconds = timeout_seconds

    def analyze_image(
        self, image_path: Path, meal_category: str, user_notes: str = ""
    ) -> VisionAnalysisResult:
        candidates_to_try = [self.model_name]
        if self.fallback_model and self.fallback_model not in candidates_to_try:
            candidates_to_try.append(self.fallback_model)

        payload = {
            "systemInstruction": {"parts": [{"text": SOUTH_INDIAN_SYSTEM_PROMPT}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": _build_user_prompt(meal_category, user_notes)},
                        {
                            "inline_data": {
                                "mime_type": "image/jpeg",
                                "data": _encode_image_b64(image_path),
                            }
                        },
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }
        headers = {"Content-Type": "application/json", "x-goog-api-key": self.api_key}

        last_exc: Exception | None = None
        body: dict | None = None
        for idx, model in enumerate(candidates_to_try):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                with httpx.Client(timeout=self.timeout_seconds) as client:
                    resp = client.post(url, headers=headers, json=payload)
                    if resp.status_code in (429, 503) and idx + 1 < len(candidates_to_try):
                        last_exc = httpx.HTTPStatusError(
                            f"{resp.status_code} on {model}", request=resp.request, response=resp
                        )
                        continue
                    resp.raise_for_status()
                    body = resp.json()
                    self.model_name = model
                    break
            except Exception as exc:
                last_exc = exc
                if idx + 1 < len(candidates_to_try):
                    continue
                raise VisionProviderError(f"Gemini request failed: {exc}") from exc

        if body is None:
            raise VisionProviderError(f"Gemini request failed: {last_exc}")

        candidates = body.get("candidates") or []
        parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
        content = "".join(part.get("text", "") for part in parts)
        if not content:
            raise VisionProviderError("Gemini returned an empty response")

        try:
            return parse_vision_json(content)
        except Exception as exc:
            raise VisionProviderError(f"Invalid structured JSON from Gemini: {exc}") from exc


class OpenAICompatVisionProvider:
    """Vision provider for OpenAI-compatible cloud APIs (Groq, OpenRouter, vLLM, etc.)."""

    def __init__(
        self,
        base_url: str,
        api_key: str,
        model_name: str,
        timeout_seconds: float = 60.0,
    ) -> None:
        if not api_key:
            raise VisionProviderError("OPENAI_COMPAT_API_KEY is not configured")
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model_name = model_name
        self.timeout_seconds = timeout_seconds

    def analyze_image(
        self, image_path: Path, meal_category: str, user_notes: str = ""
    ) -> VisionAnalysisResult:
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
        }
        image_uri = f"data:image/jpeg;base64,{_encode_image_b64(image_path)}"
        payload = {
            "model": self.model_name,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SOUTH_INDIAN_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": _build_user_prompt(meal_category, user_notes)},
                        {"type": "image_url", "image_url": {"url": image_uri}},
                    ],
                },
            ],
        }
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(f"{self.base_url}/chat/completions", json=payload, headers=headers)
                resp.raise_for_status()
                body = resp.json()
        except Exception as exc:
            raise VisionProviderError(f"OpenAI-compatible request failed: {exc}") from exc

        choices = body.get("choices") or []
        content = choices[0].get("message", {}).get("content", "") if choices else ""
        if not content:
            raise VisionProviderError("Vision API returned an empty response")

        try:
            return parse_vision_json(content)
        except Exception as exc:
            raise VisionProviderError(f"Invalid structured JSON from Vision API: {exc}") from exc


class MockVisionProvider:
    """Deterministic offline provider for tests and local UI dry-runs without a GPU."""

    model_name = "mock-south-indian-v1"

    def analyze_image(
        self, image_path: Path, meal_category: str, user_notes: str = ""
    ) -> VisionAnalysisResult:
        if meal_category == "breakfast":
            items = [
                VisionFoodItem(
                    name_en="Idli",
                    name_ta="இட்லி",
                    is_mixed_dish=False,
                    observed_components=["steamed rice-lentil cakes"],
                    portion_text="2 medium idlis (approx. visual estimate)",
                    portion_uncertainty="medium",
                    confidence=0.88,
                    is_uncertain=False,
                    categories=["carbohydrate_rich", "protein_rich"],
                    protein_g=4.5,
                    carbs_g=24.0,
                    fat_g=0.6,
                    fibre_g=1.2,
                    fruit_servings=0.0,
                    vegetable_servings=0.0,
                ),
                VisionFoodItem(
                    name_en="Sambar",
                    name_ta="சாம்பார்",
                    is_mixed_dish=True,
                    observed_components=["lentil gravy", "visible drumstick/carrot pieces"],
                    portion_text="1 small bowl (~150ml, visual estimate)",
                    portion_uncertainty="high",
                    confidence=0.72,
                    is_uncertain=False,
                    categories=["protein_rich", "vegetables", "fibre_rich"],
                    protein_g=3.5,
                    carbs_g=10.0,
                    fat_g=2.0,
                    fibre_g=2.5,
                    fruit_servings=0.0,
                    vegetable_servings=0.5,
                ),
            ]
        elif meal_category in ("evening_snacks", "other_snacks"):
            items = [
                VisionFoodItem(
                    name_en="Sundal",
                    name_ta="சுண்டல்",
                    is_mixed_dish=True,
                    observed_components=["boiled chickpeas", "grated coconut specks"],
                    portion_text="1 small cup (visual estimate)",
                    portion_uncertainty="medium",
                    confidence=0.80,
                    is_uncertain=False,
                    categories=["protein_rich", "fibre_rich"],
                    protein_g=7.0,
                    carbs_g=18.0,
                    fat_g=2.5,
                    fibre_g=5.0,
                    fruit_servings=0.0,
                    vegetable_servings=0.0,
                )
            ]
        else:
            items = [
                VisionFoodItem(
                    name_en="Steamed Rice",
                    name_ta="சாதம்",
                    is_mixed_dish=False,
                    observed_components=["white rice mound"],
                    portion_text="1 bowl (~180g cooked, visual estimate)",
                    portion_uncertainty="medium",
                    confidence=0.85,
                    categories=["carbohydrate_rich"],
                    protein_g=4.0,
                    carbs_g=42.0,
                    fat_g=0.4,
                    fibre_g=0.8,
                    fruit_servings=0.0,
                    vegetable_servings=0.0,
                ),
                VisionFoodItem(
                    name_en="Poriyal",
                    name_ta="பொரியல்",
                    is_mixed_dish=True,
                    observed_components=["chopped green beans", "grated coconut"],
                    portion_text="1/2 cup (visual estimate)",
                    portion_uncertainty="high",
                    confidence=0.62,
                    is_uncertain=True,
                    uncertainty_reason="Exact oil and vegetable mix cannot be confirmed from photo alone.",
                    categories=["vegetables", "fibre_rich"],
                    protein_g=1.8,
                    carbs_g=6.0,
                    fat_g=2.2,
                    fibre_g=2.6,
                    fruit_servings=0.0,
                    vegetable_servings=1.0,
                ),
            ]
        return VisionAnalysisResult(
            items=items,
            overall_notes="Offline preview analysis; replace with live Ollama or cloud vision in production.",
        )


def get_vision_provider() -> VisionProvider:
    """Instantiate configured vision provider."""
    settings = get_settings()
    if settings.vision_provider == "mock":
        return MockVisionProvider()
    if settings.vision_provider == "gemini":
        return GeminiVisionProvider(
            api_key=settings.gemini_api_key,
            model_name=settings.gemini_model,
            fallback_model=settings.gemini_fallback_model,
            timeout_seconds=settings.gemini_timeout_seconds,
        )
    if settings.vision_provider == "openai_compat":
        return OpenAICompatVisionProvider(
            base_url=settings.openai_compat_base_url,
            api_key=settings.openai_compat_api_key,
            model_name=settings.openai_compat_model,
            timeout_seconds=settings.ollama_timeout_seconds,
        )
    return OllamaVisionProvider(
        base_url=settings.ollama_base_url,
        model_name=settings.ollama_model,
        api_key=settings.ollama_api_key,
        timeout_seconds=settings.ollama_timeout_seconds,
    )
