import json
from pathlib import Path

from app.config import get_settings
from app.vision.provider import (
    GeminiVisionProvider,
    OpenAICompatVisionProvider,
    get_vision_provider,
)
from app.vision.schema import parse_vision_json


def test_parse_vision_json_strips_fences_and_flags_uncertainty():
    raw = """Here is the food analysis:
```json
{
  "items": [
    {
      "name_en": "Sambar",
      "name_ta": "சாம்பார்",
      "is_mixed_dish": true,
      "observed_components": ["lentil gravy", "drumstick"],
      "portion_text": "1 small bowl",
      "portion_uncertainty": "high",
      "confidence": 0.55,
      "categories": ["Protein-rich", "Vegetables", "unknown_category"],
      "protein_g": 4.0,
      "carbs_g": null,
      "fat_g": 1.5,
      "fibre_g": 2.0,
      "fruit_servings": 0.0,
      "vegetable_servings": 0.5
    }
  ]
}
```"""
    parsed = parse_vision_json(raw)
    assert len(parsed.items) == 1
    item = parsed.items[0]
    assert item.is_mixed_dish is True
    assert item.is_uncertain is True
    assert item.categories == ["protein_rich", "vegetables"]
    assert item.carbs_g is None


def test_vision_provider_selection_and_cloud_payload_parsing(tmp_path: Path, monkeypatch):
    sample_img = tmp_path / "idli.jpg"
    sample_img.write_bytes(b"\xff\xd8\xff\xe0dummy-jpeg")

    monkeypatch.setenv("VISION_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gem-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-flash-latest")
    get_settings.cache_clear()
    provider = get_vision_provider()
    assert isinstance(provider, GeminiVisionProvider)

    canned = json.dumps(
        {
            "items": [
                {
                    "name_en": "Idli",
                    "name_ta": "இட்லி",
                    "is_mixed_dish": False,
                    "observed_components": ["5 steamed white cakes"],
                    "portion_text": "5 idlis",
                    "portion_uncertainty": "low",
                    "confidence": 0.94,
                    "categories": ["carbohydrate_rich"],
                }
            ]
        }
    )

    class _FakeResp:
        def __init__(self, body, status_code=200):
            self._body = body
            self.status_code = status_code

        def raise_for_status(self):
            return None

        def json(self):
            return self._body

    class _FakeClient:
        def __init__(self, body):
            self._body = body

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, *args, **kwargs):
            return _FakeResp(self._body)

    monkeypatch.setattr(
        "app.vision.provider.httpx.Client",
        lambda **kwargs: _FakeClient({"candidates": [{"content": {"parts": [{"text": canned}]}}]}),
    )
    res = provider.analyze_image(sample_img, "dinner")
    assert res.items[0].name_en == "Idli"
    assert res.items[0].confidence == 0.94

    monkeypatch.setenv("VISION_PROVIDER", "openai_compat")
    monkeypatch.setenv("OPENAI_COMPAT_API_KEY", "test-groq-key")
    get_settings.cache_clear()
    compat_provider = get_vision_provider()
    assert isinstance(compat_provider, OpenAICompatVisionProvider)
    monkeypatch.setattr(
        "app.vision.provider.httpx.Client",
        lambda **kwargs: _FakeClient({"choices": [{"message": {"content": canned}}]}),
    )
    res2 = compat_provider.analyze_image(sample_img, "dinner")
    assert res2.items[0].name_en == "Idli"
    get_settings.cache_clear()
