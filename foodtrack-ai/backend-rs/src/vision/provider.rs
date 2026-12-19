use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};

use crate::{
    config::Settings,
    vision::{
        prompts::SOUTH_INDIAN_SYSTEM_PROMPT,
        schema::{parse_vision_json, VisionAnalysisResult, VisionFoodItem},
    },
};

pub struct VisionOutput {
    pub model_name: String,
    pub result: VisionAnalysisResult,
}

fn build_user_prompt(meal_category: &str, user_notes: &str) -> String {
    let notes = if user_notes.trim().is_empty() {
        "None"
    } else {
        user_notes.trim()
    };
    format!(
        "Meal category selected by user: {meal_category}.\nUser notes: {notes}.\nIdentify visible food items accurately regardless of meal time and return strictly valid JSON."
    )
}

pub async fn analyze_with_configured_provider(
    http: &reqwest::Client,
    settings: &Settings,
    image_bytes: &[u8],
    meal_category: &str,
    user_notes: &str,
) -> Result<VisionOutput, String> {
    match settings.vision_provider.as_str() {
        "mock" => Ok(analyze_mock(meal_category)),
        "gemini" => analyze_gemini(http, settings, image_bytes, meal_category, user_notes).await,
        "openai_compat" => {
            analyze_openai_compat(http, settings, image_bytes, meal_category, user_notes).await
        }
        _ => analyze_ollama(http, settings, image_bytes, meal_category, user_notes).await,
    }
}

async fn analyze_ollama(
    http: &reqwest::Client,
    settings: &Settings,
    image_bytes: &[u8],
    meal_category: &str,
    user_notes: &str,
) -> Result<VisionOutput, String> {
    let b64 = STANDARD.encode(image_bytes);
    let url = format!("{}/api/chat", settings.ollama_base_url.trim_end_matches('/'));
    let payload = json!({
        "model": settings.ollama_model,
        "stream": false,
        "format": "json",
        "options": {"temperature": 0.1},
        "messages": [
            {"role": "system", "content": SOUTH_INDIAN_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_user_prompt(meal_category, user_notes),
                "images": [b64],
            }
        ]
    });

    let mut req = http
        .post(&url)
        .timeout(Duration::from_secs(settings.ollama_timeout_seconds))
        .json(&payload);
    if !settings.ollama_api_key.is_empty() {
        req = req.bearer_auth(&settings.ollama_api_key);
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Ollama request failed: {e}"))?;
    if !resp.status().is_success() {
        let code = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Ollama HTTP {code}: {text}"));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("Ollama JSON decode error: {e}"))?;
    let content = body["message"]["content"]
        .as_str()
        .unwrap_or_default()
        .to_string();
    if content.is_empty() {
        return Err("Ollama returned an empty response".to_string());
    }
    let parsed = parse_vision_json(&content)?;
    Ok(VisionOutput {
        model_name: settings.ollama_model.clone(),
        result: parsed,
    })
}

async fn analyze_gemini(
    http: &reqwest::Client,
    settings: &Settings,
    image_bytes: &[u8],
    meal_category: &str,
    user_notes: &str,
) -> Result<VisionOutput, String> {
    if settings.gemini_api_key.is_empty() {
        return Err("GEMINI_API_KEY is not configured".to_string());
    }
    let b64 = STANDARD.encode(image_bytes);
    let payload = json!({
        "systemInstruction": {"parts": [{"text": SOUTH_INDIAN_SYSTEM_PROMPT}]},
        "contents": [{
            "role": "user",
            "parts": [
                {"text": build_user_prompt(meal_category, user_notes)},
                {"inline_data": {"mime_type": "image/jpeg", "data": b64}}
            ]
        }],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json"
        }
    });

    let mut candidates = vec![settings.gemini_model.clone()];
    if !settings.gemini_fallback_model.is_empty()
        && !candidates.contains(&settings.gemini_fallback_model)
    {
        candidates.push(settings.gemini_fallback_model.clone());
    }

    let mut last_err = String::from("Gemini request failed");
    for (idx, model) in candidates.iter().enumerate() {
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        );
        let res = http
            .post(&url)
            .timeout(Duration::from_secs(settings.gemini_timeout_seconds))
            .header("x-goog-api-key", &settings.gemini_api_key)
            .json(&payload)
            .send()
            .await;

        match res {
            Ok(resp) => {
                let status = resp.status();
                if (status.as_u16() == 429 || status.as_u16() == 503) && idx + 1 < candidates.len()
                {
                    last_err = format!("Gemini {status} on {model}");
                    continue;
                }
                if !status.is_success() {
                    let body_txt = resp.text().await.unwrap_or_default();
                    return Err(format!("Gemini HTTP {status}: {body_txt}"));
                }
                let body: Value = resp
                    .json()
                    .await
                    .map_err(|e| format!("Gemini JSON decode failed: {e}"))?;
                let mut content = String::new();
                if let Some(parts) = body["candidates"][0]["content"]["parts"].as_array() {
                    for p in parts {
                        if let Some(t) = p["text"].as_str() {
                            content.push_str(t);
                        }
                    }
                }
                if content.is_empty() {
                    return Err("Gemini returned an empty response".to_string());
                }
                let parsed = parse_vision_json(&content)?;
                return Ok(VisionOutput {
                    model_name: model.clone(),
                    result: parsed,
                });
            }
            Err(e) => {
                last_err = format!("Gemini request error on {model}: {e}");
                if idx + 1 < candidates.len() {
                    continue;
                }
            }
        }
    }
    Err(last_err)
}

async fn analyze_openai_compat(
    http: &reqwest::Client,
    settings: &Settings,
    image_bytes: &[u8],
    meal_category: &str,
    user_notes: &str,
) -> Result<VisionOutput, String> {
    if settings.openai_compat_api_key.is_empty() {
        return Err("OPENAI_COMPAT_API_KEY is not configured".to_string());
    }
    let b64 = STANDARD.encode(image_bytes);
    let url = format!(
        "{}/chat/completions",
        settings.openai_compat_base_url.trim_end_matches('/')
    );
    let image_uri = format!("data:image/jpeg;base64,{b64}");
    let payload = json!({
        "model": settings.openai_compat_model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SOUTH_INDIAN_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": build_user_prompt(meal_category, user_notes)},
                    {"type": "image_url", "image_url": {"url": image_uri}}
                ]
            }
        ]
    });

    let resp = http
        .post(&url)
        .timeout(Duration::from_secs(settings.ollama_timeout_seconds))
        .bearer_auth(&settings.openai_compat_api_key)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("OpenAI-compatible request failed: {e}"))?;
    if !resp.status().is_success() {
        let code = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Vision API HTTP {code}: {text}"));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("Vision API JSON decode error: {e}"))?;
    let content = body["choices"][0]["message"]["content"]
        .as_str()
        .unwrap_or_default()
        .to_string();
    if content.is_empty() {
        return Err("Vision API returned an empty response".to_string());
    }
    let parsed = parse_vision_json(&content)?;
    Ok(VisionOutput {
        model_name: settings.openai_compat_model.clone(),
        result: parsed,
    })
}

pub fn analyze_mock(meal_category: &str) -> VisionOutput {
    let items = match meal_category {
        "breakfast" => vec![
            VisionFoodItem {
                name_en: "Idli".to_string(),
                name_ta: "இட்லி".to_string(),
                is_mixed_dish: false,
                observed_components: vec!["steamed rice-lentil cakes".to_string()],
                portion_text: "2 medium idlis (approx. visual estimate)".to_string(),
                portion_uncertainty: "medium".to_string(),
                confidence: 0.88,
                is_uncertain: false,
                uncertainty_reason: String::new(),
                categories: vec!["carbohydrate_rich".to_string(), "protein_rich".to_string()],
                protein_g: Some(4.5),
                carbs_g: Some(24.0),
                fat_g: Some(0.6),
                fibre_g: Some(1.2),
                fruit_servings: Some(0.0),
                vegetable_servings: Some(0.0),
            },
            VisionFoodItem {
                name_en: "Sambar".to_string(),
                name_ta: "சாம்பார்".to_string(),
                is_mixed_dish: true,
                observed_components: vec![
                    "lentil gravy".to_string(),
                    "visible drumstick/carrot pieces".to_string(),
                ],
                portion_text: "1 small bowl (~150ml, visual estimate)".to_string(),
                portion_uncertainty: "high".to_string(),
                confidence: 0.72,
                is_uncertain: false,
                uncertainty_reason: String::new(),
                categories: vec![
                    "protein_rich".to_string(),
                    "vegetables".to_string(),
                    "fibre_rich".to_string(),
                ],
                protein_g: Some(3.5),
                carbs_g: Some(10.0),
                fat_g: Some(2.0),
                fibre_g: Some(2.5),
                fruit_servings: Some(0.0),
                vegetable_servings: Some(0.5),
            },
        ],
        "evening_snacks" | "other_snacks" => vec![VisionFoodItem {
            name_en: "Sundal".to_string(),
            name_ta: "சுண்டல்".to_string(),
            is_mixed_dish: true,
            observed_components: vec![
                "boiled chickpeas".to_string(),
                "grated coconut specks".to_string(),
            ],
            portion_text: "1 small cup (visual estimate)".to_string(),
            portion_uncertainty: "medium".to_string(),
            confidence: 0.80,
            is_uncertain: false,
            uncertainty_reason: String::new(),
            categories: vec!["protein_rich".to_string(), "fibre_rich".to_string()],
            protein_g: Some(7.0),
            carbs_g: Some(18.0),
            fat_g: Some(2.5),
            fibre_g: Some(5.0),
            fruit_servings: Some(0.0),
            vegetable_servings: Some(0.0),
        }],
        _ => vec![
            VisionFoodItem {
                name_en: "Steamed Rice".to_string(),
                name_ta: "சாதம்".to_string(),
                is_mixed_dish: false,
                observed_components: vec!["white rice mound".to_string()],
                portion_text: "1 bowl (~180g cooked, visual estimate)".to_string(),
                portion_uncertainty: "medium".to_string(),
                confidence: 0.85,
                is_uncertain: false,
                uncertainty_reason: String::new(),
                categories: vec!["carbohydrate_rich".to_string()],
                protein_g: Some(4.0),
                carbs_g: Some(42.0),
                fat_g: Some(0.4),
                fibre_g: Some(0.8),
                fruit_servings: Some(0.0),
                vegetable_servings: Some(0.0),
            },
            VisionFoodItem {
                name_en: "Poriyal".to_string(),
                name_ta: "பொரியல்".to_string(),
                is_mixed_dish: true,
                observed_components: vec![
                    "chopped green beans".to_string(),
                    "grated coconut".to_string(),
                ],
                portion_text: "1/2 cup (visual estimate)".to_string(),
                portion_uncertainty: "high".to_string(),
                confidence: 0.62,
                is_uncertain: true,
                uncertainty_reason:
                    "Exact oil and vegetable mix cannot be confirmed from photo alone.".to_string(),
                categories: vec!["vegetables".to_string(), "fibre_rich".to_string()],
                protein_g: Some(1.8),
                carbs_g: Some(6.0),
                fat_g: Some(2.2),
                fibre_g: Some(2.6),
                fruit_servings: Some(0.0),
                vegetable_servings: Some(1.0),
            },
        ],
    };

    VisionOutput {
        model_name: "mock-south-indian-v1".to_string(),
        result: VisionAnalysisResult {
            items,
            overall_notes: "Offline preview analysis; replace with live Ollama or cloud vision in production.".to_string(),
            disclaimer: "Photo-based nutrition values are approximate estimates based only on visible food and cannot measure hidden oils, salt, or exact weights.".to_string(),
        },
    }
}
