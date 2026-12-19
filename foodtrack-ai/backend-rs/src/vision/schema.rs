use serde::{Deserialize, Deserializer, Serialize};

use crate::db::NUTRITION_CATEGORIES;

fn map_category(raw: &str) -> Option<&'static str> {
    let key = raw.trim().to_ascii_lowercase();
    let mapped = match key.as_str() {
        "protein-rich" | "protein rich" | "protein" | "protein_rich" => "protein_rich",
        "carbohydrate-rich" | "carbohydrate rich" | "carbs" | "carbohydrate_rich" => {
            "carbohydrate_rich"
        }
        "fibre-rich" | "fiber-rich" | "fibre rich" | "fiber rich" | "fibre_rich" => "fibre_rich",
        "fruit" | "fruits" => "fruits",
        "vegetable" | "vegetables" => "vegetables",
        "dairy" => "dairy",
        "fat-rich" | "fat rich" | "fat-rich foods" | "fat_rich" => "fat_rich",
        other => other,
    };
    NUTRITION_CATEGORIES.iter().copied().find(|c| *c == mapped)
}

fn deserialize_categories<'de, D>(deserializer: D) -> Result<Vec<String>, D::Error>
where
    D: Deserializer<'de>,
{
    let raw: Vec<String> = Option::<Vec<String>>::deserialize(deserializer)?.unwrap_or_default();
    let mut out = Vec::new();
    for entry in raw {
        if let Some(norm) = map_category(&entry) {
            if !out.iter().any(|x| x == norm) {
                out.push(norm.to_string());
            }
        }
    }
    Ok(out)
}

fn deserialize_components<'de, D>(deserializer: D) -> Result<Vec<String>, D::Error>
where
    D: Deserializer<'de>,
{
    let raw: Vec<String> = Option::<Vec<String>>::deserialize(deserializer)?.unwrap_or_default();
    Ok(raw
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .take(15)
        .collect())
}

fn default_portion_text() -> String {
    "1 serving (visual estimate)".to_string()
}

fn default_portion_uncertainty() -> String {
    "medium".to_string()
}

fn default_confidence() -> f64 {
    0.5
}

fn default_disclaimer() -> String {
    "Photo-based nutrition values are approximate estimates based only on visible food and cannot measure hidden oils, salt, or exact weights.".to_string()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VisionFoodItem {
    pub name_en: String,
    #[serde(default)]
    pub name_ta: String,
    #[serde(default)]
    pub is_mixed_dish: bool,
    #[serde(default, deserialize_with = "deserialize_components")]
    pub observed_components: Vec<String>,
    #[serde(default = "default_portion_text")]
    pub portion_text: String,
    #[serde(default = "default_portion_uncertainty")]
    pub portion_uncertainty: String,
    #[serde(default = "default_confidence")]
    pub confidence: f64,
    #[serde(default)]
    pub is_uncertain: bool,
    #[serde(default)]
    pub uncertainty_reason: String,
    #[serde(default, deserialize_with = "deserialize_categories")]
    pub categories: Vec<String>,

    pub protein_g: Option<f64>,
    pub carbs_g: Option<f64>,
    pub fat_g: Option<f64>,
    pub fibre_g: Option<f64>,
    pub fruit_servings: Option<f64>,
    pub vegetable_servings: Option<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VisionAnalysisResult {
    #[serde(default)]
    pub items: Vec<VisionFoodItem>,
    #[serde(default)]
    pub overall_notes: String,
    #[serde(default = "default_disclaimer")]
    pub disclaimer: String,
}

fn clamp_non_neg(v: Option<f64>, max: f64) -> Option<f64> {
    v.and_then(|x| {
        if x.is_finite() && x >= 0.0 {
            Some(x.min(max))
        } else {
            None
        }
    })
}

pub fn parse_vision_json(raw_text: &str) -> Result<VisionAnalysisResult, String> {
    let trimmed = raw_text.trim();
    let json_slice = if let Some(start) = trimmed.find('{') {
        if let Some(end) = trimmed.rfind('}') {
            if end > start {
                &trimmed[start..=end]
            } else {
                trimmed
            }
        } else {
            trimmed
        }
    } else {
        trimmed
    };

    let mut result: VisionAnalysisResult =
        serde_json::from_str(json_slice).map_err(|e| format!("Invalid JSON: {e}"))?;

    for item in &mut result.items {
        item.name_en = item.name_en.trim().chars().take(160).collect();
        if item.name_en.is_empty() {
            item.name_en = "Unidentified Food".to_string();
        }
        item.name_ta = item.name_ta.trim().chars().take(160).collect();
        item.confidence = item.confidence.clamp(0.0, 1.0);
        if !matches!(item.portion_uncertainty.as_str(), "low" | "medium" | "high") {
            item.portion_uncertainty = "medium".to_string();
        }
        if item.confidence < 0.65 && !item.is_uncertain {
            item.is_uncertain = true;
            if item.uncertainty_reason.is_empty() {
                item.uncertainty_reason = "Low visual confidence; please review.".to_string();
            }
        }
        item.protein_g = clamp_non_neg(item.protein_g, 500.0);
        item.carbs_g = clamp_non_neg(item.carbs_g, 1000.0);
        item.fat_g = clamp_non_neg(item.fat_g, 500.0);
        item.fibre_g = clamp_non_neg(item.fibre_g, 200.0);
        item.fruit_servings = clamp_non_neg(item.fruit_servings, 20.0);
        item.vegetable_servings = clamp_non_neg(item.vegetable_servings, 20.0);
    }

    Ok(result)
}
