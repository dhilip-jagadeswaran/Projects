use chrono::{TimeZone, Utc};
use foodtrack_server::{
    auth::security::{
        generate_session_token, hash_password, hash_session_token, verify_password,
        LoginRateLimiter,
    },
    config::normalize_pg_url,
    db::{MealItemRow, MealRow},
    integrations::{pdf_report::build_monthly_pdf, sheets_sync::format_meal_row},
    meals::{
        analytics::{
            compute_meal_totals, parse_tz, CategoryCount, MacroSums, MealSlotCount,
            MissingDataSummary, MonthDeltas, MonthlyAnalytics, PreviousMonthComparison,
            TopFoodEntry,
        },
        storage::{resolve_photo_path, save_uploaded_photo},
    },
    vision::{provider::analyze_mock, schema::parse_vision_json},
};
use image::{ImageFormat, RgbImage};
use serde_json::json;
use std::io::Cursor;

#[test]
fn spec_auth_argon2_hmac_and_rate_limiter() {
    let hash = hash_password("mother-pass-123").unwrap();
    assert!(hash.starts_with("$argon2id$"));
    assert!(verify_password("mother-pass-123", &hash));
    assert!(!verify_password("wrong", &hash));

    let tok = generate_session_token();
    assert!(tok.len() >= 32);
    let h1 = hash_session_token(&tok, "secret");
    let h2 = hash_session_token(&tok, "secret");
    assert_eq!(h1, h2);
    assert_ne!(h1, hash_session_token(&tok, "other-secret"));

    let rl = LoginRateLimiter::new(3, 300);
    assert!(!rl.is_blocked("1.2.3.4:amma"));
    rl.record_failure("1.2.3.4:amma");
    rl.record_failure("1.2.3.4:amma");
    assert!(!rl.is_blocked("1.2.3.4:amma"));
    rl.record_failure("1.2.3.4:amma");
    assert!(rl.is_blocked("1.2.3.4:amma"));
    rl.clear("1.2.3.4:amma");
    assert!(!rl.is_blocked("1.2.3.4:amma"));
}

#[test]
fn spec_vision_json_strips_fences_and_flags_uncertainty() {
    let raw = r#"Here is the analysis:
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
      "categories": ["Protein-rich", "Vegetables", "unknown_cat"],
      "protein_g": 4.0,
      "carbs_g": null,
      "fat_g": 1.5,
      "fibre_g": 2.0,
      "fruit_servings": 0.0,
      "vegetable_servings": 0.5
    }
  ]
}
```"#;
    let parsed = parse_vision_json(raw).unwrap();
    assert_eq!(parsed.items.len(), 1);
    let item = &parsed.items[0];
    assert!(item.is_mixed_dish);
    assert!(item.is_uncertain);
    assert_eq!(item.categories, vec!["protein_rich", "vegetables"]);
    assert!(item.carbs_g.is_none());

    let mock = analyze_mock("breakfast");
    assert_eq!(mock.result.items.len(), 2);
    assert_eq!(mock.result.items[0].name_en, "Idli");
}

#[test]
fn spec_image_storage_resizes_and_prevents_traversal() {
    let dir = tempfile::tempdir().unwrap();
    let img = RgbImage::new(2000, 1000);
    let mut raw = Vec::new();
    img.write_to(&mut Cursor::new(&mut raw), ImageFormat::Png)
        .unwrap();

    let rel = save_uploaded_photo(dir.path(), 5 * 1024 * 1024, &raw, Utc::now()).unwrap();
    let resolved = resolve_photo_path(dir.path(), &rel).unwrap();
    let decoded = image::open(&resolved).unwrap();
    assert!(decoded.width() <= 1600);
    assert!(decoded.height() <= 1600);

    assert!(resolve_photo_path(dir.path(), "../../etc/passwd").is_err());
}

#[test]
fn spec_analytics_totals_sheets_row_and_pdf_report() {
    let item = MealItemRow {
        id: "i1".to_string(),
        meal_id: "m1".to_string(),
        sort_order: 0,
        name_en: "Idli".to_string(),
        name_ta: "இட்லி".to_string(),
        is_mixed_dish: false,
        observed_components: json!(["2 idlis"]),
        portion_text: "2 pcs".to_string(),
        portion_uncertainty: "low".to_string(),
        confidence: Some(0.9),
        is_uncertain: false,
        uncertainty_reason: String::new(),
        categories: json!(["carbohydrate_rich", "protein_rich"]),
        protein_g: Some(4.5),
        carbs_g: Some(24.0),
        fat_g: Some(0.6),
        fibre_g: Some(1.2),
        fruit_servings: Some(0.0),
        vegetable_servings: Some(0.0),
        is_user_corrected: false,
    };
    let totals = compute_meal_totals(std::slice::from_ref(&item));
    assert_eq!(totals.protein_g, 4.5);
    assert_eq!(totals.items_with_missing_nutrition, 0);

    let meal = MealRow {
        id: "m1".to_string(),
        user_id: "u1".to_string(),
        recorded_at: Utc.with_ymd_and_hms(2026, 12, 15, 3, 0, 0).unwrap(),
        meal_category: "breakfast".to_string(),
        photo_path: "2026/12/a.jpg".to_string(),
        user_notes: "Warm".to_string(),
        ai_status: "analyzed".to_string(),
        ai_model: "gemini".to_string(),
        ai_raw_json: None,
        ai_disclaimer: "approx".to_string(),
        ai_error: None,
        sheets_synced_at: None,
        sheets_sync_error: None,
        created_at: Utc::now(),
        updated_at: Utc.with_ymd_and_hms(2026, 12, 15, 3, 5, 0).unwrap(),
    };
    let row = format_meal_row(&meal, &[item], "Amma", parse_tz("Asia/Kolkata"));
    assert_eq!(row[0], json!("m1"));
    assert_eq!(row[1], json!("2026-12-15 08:30"));
    assert_eq!(row[2], json!("Amma"));

    let report = MonthlyAnalytics {
        month: "2026-12".to_string(),
        days_in_month: 31,
        days_in_scope: 19,
        total_meals_recorded: 10,
        total_food_items: 18,
        days_with_meals: 9,
        meal_consistency_pct: 47.4,
        food_variety_count: 7,
        averages_per_logged_day: MacroSums {
            protein_g: 32.0,
            carbs_g: 150.0,
            fat_g: 25.0,
            fibre_g: 16.0,
            fruit_servings: 1.0,
            vegetable_servings: 2.0,
        },
        totals: MacroSums {
            protein_g: 288.0,
            carbs_g: 1350.0,
            fat_g: 225.0,
            fibre_g: 144.0,
            fruit_servings: 9.0,
            vegetable_servings: 18.0,
        },
        category_distribution: vec![
            CategoryCount { category: "protein_rich".to_string(), count: 6 },
            CategoryCount { category: "carbohydrate_rich".to_string(), count: 9 },
        ],
        meal_slot_distribution: vec![MealSlotCount { meal_category: "breakfast".to_string(), count: 5 }],
        top_foods: vec![TopFoodEntry { name_en: "Idli".to_string(), name_ta: "இட்லி".to_string(), count: 5 }],
        missing_data: MissingDataSummary {
            missing_main_meals_count: 4,
            days_without_records_count: 2,
            days_without_records: vec!["2026-12-01".to_string()],
            items_missing_nutrition: 0,
            uncertain_items_count: 1,
        },
        daily_series: Vec::new(),
        previous_month_comparison: PreviousMonthComparison {
            previous_month: "2026-11".to_string(),
            previous_total_meals: 0,
            previous_consistency_pct: 0.0,
            previous_averages: MacroSums {
                protein_g: 0.0,
                carbs_g: 0.0,
                fat_g: 0.0,
                fibre_g: 0.0,
                fruit_servings: 0.0,
                vegetable_servings: 0.0,
            },
            deltas: MonthDeltas {
                meals_delta: 10,
                consistency_delta_pct: 47.4,
                protein_avg_delta_g: 32.0,
                carbs_avg_delta_g: 150.0,
                fibre_avg_delta_g: 16.0,
                fruit_avg_delta: 1.0,
                vegetable_avg_delta: 2.0,
            },
        },
    };
    let pdf = build_monthly_pdf(&report, "Amma").unwrap();
    assert!(pdf.starts_with(b"%PDF-"));
    assert_eq!(
        normalize_pg_url("postgresql+psycopg://u:p@host:5432/db"),
        "postgres://u:p@host:5432/db"
    );
    assert_eq!(
        normalize_pg_url("postgresql://u:p@ep-x.aws.neon.tech/neondb?sslmode=require&channel_binding=require"),
        "postgresql://u:p@ep-x.aws.neon.tech/neondb?sslmode=require"
    );
}
