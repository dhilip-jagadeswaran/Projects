use chrono::Utc;
use chrono_tz::Tz;
use jsonwebtoken::{encode, Algorithm, EncodingKey, Header};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::PgPool;

use crate::{
    config::Settings,
    db::{MealItemRow, MealRow, MEAL_COLS},
    meals::analytics::{compute_meal_totals, parse_tz},
};

pub const SHEET_HEADERS: &[&str] = &[
    "meal_id",
    "recorded_at_local",
    "user",
    "meal_category",
    "items_summary",
    "protein_g",
    "carbs_g",
    "fat_g",
    "fibre_g",
    "fruit_servings",
    "vegetable_servings",
    "ai_status",
    "user_notes",
    "updated_at",
];

#[derive(Deserialize)]
struct OAuthUserCreds {
    client_id: String,
    client_secret: String,
    refresh_token: String,
    token_uri: Option<String>,
}

#[derive(Deserialize)]
struct ServiceAccountCreds {
    client_email: String,
    private_key: String,
    token_uri: Option<String>,
}

#[derive(Serialize)]
struct JwtClaims<'a> {
    iss: &'a str,
    scope: &'a str,
    aud: &'a str,
    exp: i64,
    iat: i64,
}

async fn obtain_google_access_token(
    http: &reqwest::Client,
    settings: &Settings,
) -> Result<String, String> {
    let raw = if !settings.google_credentials_json.trim().is_empty() {
        settings.google_credentials_json.clone()
    } else if settings.google_service_account_file.is_file() {
        std::fs::read_to_string(&settings.google_service_account_file)
            .map_err(|e| format!("Cannot read credentials file: {e}"))?
    } else {
        return Err("Google credentials not configured".to_string());
    };
    let val: Value =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid credentials JSON: {e}"))?;

    let is_oauth = val.get("type").and_then(|v| v.as_str()) == Some("authorized_user")
        || (val.get("refresh_token").is_some() && val.get("client_id").is_some());

    if is_oauth {
        let creds: OAuthUserCreds =
            serde_json::from_value(val).map_err(|e| format!("Invalid OAuth JSON: {e}"))?;
        let token_uri = creds
            .token_uri
            .as_deref()
            .unwrap_or("https://oauth2.googleapis.com/token");
        let resp = http
            .post(token_uri)
            .form(&[
                ("client_id", creds.client_id.as_str()),
                ("client_secret", creds.client_secret.as_str()),
                ("refresh_token", creds.refresh_token.as_str()),
                ("grant_type", "refresh_token"),
            ])
            .send()
            .await
            .map_err(|e| format!("OAuth refresh failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("OAuth refresh HTTP {status}: {text}"));
        }
        let body: Value = resp.json().await.map_err(|e| format!("Token parse error: {e}"))?;
        body["access_token"]
            .as_str()
            .map(|s| s.to_string())
            .ok_or_else(|| "Missing access_token in OAuth response".to_string())
    } else {
        let sa: ServiceAccountCreds = serde_json::from_value(val)
            .map_err(|e| format!("Invalid Service Account JSON: {e}"))?;
        let token_uri = sa
            .token_uri
            .as_deref()
            .unwrap_or("https://oauth2.googleapis.com/token");
        let now = Utc::now().timestamp();
        let claims = JwtClaims {
            iss: &sa.client_email,
            scope: "https://www.googleapis.com/auth/spreadsheets",
            aud: token_uri,
            iat: now,
            exp: now + 3600,
        };
        let key = EncodingKey::from_rsa_pem(sa.private_key.as_bytes())
            .map_err(|e| format!("Invalid service account private_key: {e}"))?;
        let assertion = encode(&Header::new(Algorithm::RS256), &claims, &key)
            .map_err(|e| format!("JWT encode failed: {e}"))?;

        let resp = http
            .post(token_uri)
            .form(&[
                ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
                ("assertion", assertion.as_str()),
            ])
            .send()
            .await
            .map_err(|e| format!("Service account token failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("Service account token HTTP {status}: {text}"));
        }
        let body: Value = resp.json().await.map_err(|e| format!("Token parse error: {e}"))?;
        body["access_token"]
            .as_str()
            .map(|s| s.to_string())
            .ok_or_else(|| "Missing access_token in service account response".to_string())
    }
}

pub fn format_meal_row(
    meal: &MealRow,
    items: &[MealItemRow],
    display_name: &str,
    tz: Tz,
) -> Vec<Value> {
    let local_recorded = meal
        .recorded_at
        .with_timezone(&tz)
        .format("%Y-%m-%d %H:%M")
        .to_string();
    let local_updated = meal
        .updated_at
        .with_timezone(&tz)
        .format("%Y-%m-%d %H:%M")
        .to_string();
    let totals = compute_meal_totals(items);
    let summary = items
        .iter()
        .map(|i| {
            let portion = if i.portion_text.is_empty() {
                "est."
            } else {
                &i.portion_text
            };
            format!("{} ({portion})", i.name_en)
        })
        .collect::<Vec<_>>()
        .join("; ");

    vec![
        json!(meal.id),
        json!(local_recorded),
        json!(display_name),
        json!(meal.meal_category),
        json!(summary),
        json!(totals.protein_g),
        json!(totals.carbs_g),
        json!(totals.fat_g),
        json!(totals.fibre_g),
        json!(totals.fruit_servings),
        json!(totals.vegetable_servings),
        json!(meal.ai_status),
        json!(meal.user_notes),
        json!(local_updated),
    ]
}

async fn ensure_worksheet_and_headers(
    http: &reqwest::Client,
    token: &str,
    spreadsheet_id: &str,
    sheet_name: &str,
) -> Result<(Option<i64>, Vec<String>), String> {
    let meta_url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}?fields=sheets.properties(sheetId,title)"
    );
    let meta_resp = http
        .get(&meta_url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Sheets metadata request failed: {e}"))?;
    if !meta_resp.status().is_success() {
        let st = meta_resp.status();
        let txt = meta_resp.text().await.unwrap_or_default();
        return Err(format!("Sheets metadata HTTP {st}: {txt}"));
    }
    let meta: Value = meta_resp
        .json()
        .await
        .map_err(|e| format!("Sheets metadata parse error: {e}"))?;

    let mut sheet_id: Option<i64> = None;
    if let Some(sheets) = meta["sheets"].as_array() {
        for s in sheets {
            if s["properties"]["title"].as_str() == Some(sheet_name) {
                sheet_id = s["properties"]["sheetId"].as_i64();
                break;
            }
        }
    }

    if sheet_id.is_none() {
        let batch_url =
            format!("https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}:batchUpdate");
        let add_resp = http
            .post(&batch_url)
            .bearer_auth(token)
            .json(&json!({ "requests": [{ "addSheet": { "properties": { "title": sheet_name } } }] }))
            .send()
            .await
            .map_err(|e| format!("Add sheet failed: {e}"))?;
        if !add_resp.status().is_success() {
            let st = add_resp.status();
            let txt = add_resp.text().await.unwrap_or_default();
            return Err(format!("Add sheet HTTP {st}: {txt}"));
        }
        let add_body: Value = add_resp.json().await.unwrap_or_default();
        sheet_id = add_body["replies"][0]["addSheet"]["properties"]["sheetId"].as_i64();
    }

    let range_a = urlencoding::encode(&format!("{sheet_name}!A:A")).into_owned();
    let get_url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{range_a}"
    );
    let col_resp = http
        .get(&get_url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Sheets read column A failed: {e}"))?;
    let col_body: Value = col_resp.json().await.unwrap_or_default();
    let mut col_a = Vec::new();
    if let Some(rows) = col_body["values"].as_array() {
        for r in rows {
            col_a.push(
                r.as_array()
                    .and_then(|arr| arr.first())
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
            );
        }
    }

    if col_a.is_empty() {
        let range_hdr = urlencoding::encode(&format!("{sheet_name}!A1:N1")).into_owned();
        let put_url = format!(
            "https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{range_hdr}?valueInputOption=USER_ENTERED"
        );
        let hdr_values: Vec<Value> = SHEET_HEADERS.iter().map(|h| json!(h)).collect();
        let hdr_resp = http
            .put(&put_url)
            .bearer_auth(token)
            .json(&json!({ "values": [hdr_values] }))
            .send()
            .await
            .map_err(|e| format!("Write headers failed: {e}"))?;
        if !hdr_resp.status().is_success() {
            let st = hdr_resp.status();
            let txt = hdr_resp.text().await.unwrap_or_default();
            return Err(format!("Write headers HTTP {st}: {txt}"));
        }
        col_a.push("meal_id".to_string());
    }

    Ok((sheet_id, col_a))
}

pub async fn sync_meal_to_sheets(
    db: &PgPool,
    http: &reqwest::Client,
    settings: &Settings,
    meal_id: &str,
) -> bool {
    if !settings.google_sheets_enabled {
        return false;
    }
    let q = format!("SELECT {MEAL_COLS} FROM meals WHERE id = $1");
    let Ok(Some(meal)) = sqlx::query_as::<_, MealRow>(&q)
        .bind(meal_id)
        .fetch_optional(db)
        .await
    else {
        return false;
    };

    let items: Vec<MealItemRow> =
        sqlx::query_as("SELECT * FROM meal_items WHERE meal_id = $1 ORDER BY sort_order ASC")
            .bind(meal_id)
            .fetch_all(db)
            .await
            .unwrap_or_default();

    let display_name: String = sqlx::query_scalar("SELECT display_name FROM users WHERE id = $1")
        .bind(&meal.user_id)
        .fetch_optional(db)
        .await
        .ok()
        .flatten()
        .unwrap_or_else(|| meal.user_id.clone());

    let tz = parse_tz(&settings.app_timezone);

    let outcome: Result<(), String> = async {
        if settings.google_sheets_spreadsheet_id.is_empty() {
            return Err("GOOGLE_SHEETS_SPREADSHEET_ID not configured".to_string());
        }
        let token = obtain_google_access_token(http, settings).await?;
        let sheet_name = &settings.google_sheets_worksheet_name;
        let spreadsheet_id = &settings.google_sheets_spreadsheet_id;
        let (_, col_a) =
            ensure_worksheet_and_headers(http, &token, spreadsheet_id, sheet_name).await?;
        let row_values = format_meal_row(&meal, &items, &display_name, tz);

        if let Some(idx) = col_a.iter().position(|id| id == &meal.id) {
            let row_num = idx + 1;
            let range = urlencoding::encode(&format!("{sheet_name}!A{row_num}:N{row_num}")).into_owned();
            let url = format!(
                "https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{range}?valueInputOption=USER_ENTERED"
            );
            let resp = http
                .put(&url)
                .bearer_auth(&token)
                .json(&json!({ "values": [row_values] }))
                .send()
                .await
                .map_err(|e| format!("Sheets update failed: {e}"))?;
            if !resp.status().is_success() {
                let st = resp.status();
                let txt = resp.text().await.unwrap_or_default();
                return Err(format!("Sheets update HTTP {st}: {txt}"));
            }
        } else {
            let range = urlencoding::encode(&format!("{sheet_name}!A:N")).into_owned();
            let url = format!(
                "https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS"
            );
            let resp = http
                .post(&url)
                .bearer_auth(&token)
                .json(&json!({ "values": [row_values] }))
                .send()
                .await
                .map_err(|e| format!("Sheets append failed: {e}"))?;
            if !resp.status().is_success() {
                let st = resp.status();
                let txt = resp.text().await.unwrap_or_default();
                return Err(format!("Sheets append HTTP {st}: {txt}"));
            }
        }
        Ok(())
    }
    .await;

    match outcome {
        Ok(()) => {
            let _ = sqlx::query(
                "UPDATE meals SET sheets_synced_at = $1, sheets_sync_error = NULL WHERE id = $2",
            )
            .bind(Utc::now())
            .bind(meal_id)
            .execute(db)
            .await;
            true
        }
        Err(err) => {
            let trimmed: String = err.chars().take(500).collect();
            let _ = sqlx::query("UPDATE meals SET sheets_sync_error = $1 WHERE id = $2")
                .bind(trimmed)
                .bind(meal_id)
                .execute(db)
                .await;
            false
        }
    }
}

pub async fn sync_all_pending_to_sheets(
    db: &PgPool,
    http: &reqwest::Client,
    settings: &Settings,
) -> Value {
    if !settings.google_sheets_enabled {
        return json!({
            "enabled": false,
            "synced": 0,
            "failed": 0,
            "message": "Google Sheets sync is disabled."
        });
    }

    let meal_ids: Vec<String> = sqlx::query_scalar(
        "SELECT id FROM meals
         WHERE sheets_synced_at IS NULL OR updated_at > sheets_synced_at OR sheets_sync_error IS NOT NULL
         ORDER BY recorded_at ASC",
    )
    .fetch_all(db)
    .await
    .unwrap_or_default();

    let mut synced = 0usize;
    let mut failed = 0usize;
    for id in meal_ids {
        if sync_meal_to_sheets(db, http, settings, &id).await {
            synced += 1;
        } else {
            failed += 1;
        }
    }

    json!({ "enabled": true, "synced": synced, "failed": failed })
}

pub async fn delete_meal_from_sheets(
    http: &reqwest::Client,
    settings: &Settings,
    meal_id: &str,
) {
    if !settings.google_sheets_enabled || settings.google_sheets_spreadsheet_id.is_empty() {
        return;
    }
    let Ok(token) = obtain_google_access_token(http, settings).await else {
        return;
    };
    let sheet_name = &settings.google_sheets_worksheet_name;
    let spreadsheet_id = &settings.google_sheets_spreadsheet_id;
    let Ok((Some(sheet_id), col_a)) =
        ensure_worksheet_and_headers(http, &token, spreadsheet_id, sheet_name).await
    else {
        return;
    };
    let Some(row_index) = col_a.iter().position(|id| id == meal_id) else {
        return;
    };
    let batch_url =
        format!("https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}:batchUpdate");
    let _ = http
        .post(&batch_url)
        .bearer_auth(&token)
        .json(&json!({
            "requests": [{
                "deleteDimension": {
                    "range": {
                        "sheetId": sheet_id,
                        "dimension": "ROWS",
                        "startIndex": row_index,
                        "endIndex": row_index + 1
                    }
                }
            }]
        }))
        .send()
        .await;
}
