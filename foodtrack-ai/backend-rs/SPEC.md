# FoodTrack AI — Rust Backend Specification (`backend-rs`)

## 1. Purpose & Non-Negotiable Invariants

1. **100% API Parity**: `foodtrack-server` must serve the existing React PWA (`static_dist/`) and expose the exact `/api/*` routes, JSON schemas, status codes, and HTTP-only cookie semantics expected by `frontend/src/api/client.ts`.
2. **Database Compatibility**: Must operate seamlessly against the existing PostgreSQL 16 schema (`users`, `user_sessions`, `meals`, `meal_items`) without dropping or altering existing data.
3. **Security Invariants**:
   - Passwords hashed with Argon2id (`$argon2id$...`), compatible with existing Python `argon2-cffi` hashes.
   - Opaque random session tokens (32 bytes URL-safe), stored in `user_sessions.token_hash` as HMAC-SHA256 keyed by `SECRET_KEY`.
   - Cookies set with `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=SESSION_TTL_HOURS * 3600`, and `Secure` controlled by `COOKIE_SECURE`.
   - Login rate-limiter: block after 10 consecutive failed attempts per `(client_ip, username)` within 300s (`429`).
   - `POST /api/auth/dev-login` and `GET /api/auth/dev-options` **must** enforce `APP_ENV == "development"` (`403` otherwise).
   - Private meal photos: never served statically; `GET /api/meals/{id}/photo` requires valid session and `(user.role == "admin" || meal.user_id == user.id)`.
   - Uploaded images re-encoded to JPEG (`<= 1600px` max dimension, EXIF/GPS metadata stripped).
4. **Honesty & Uncertainty Invariants**:
   - AI vision never fabricates missing nutrition values (`null` stays `null` if omitted).
   - Items with `confidence < 0.65` are automatically flagged `is_uncertain = true`.
   - PostgreSQL remains the source of truth; Google Sheets sync runs asynchronously and records `sheets_synced_at` / `sheets_sync_error` without failing meal saves.

---

## 2. Configuration Contract (`.env`)

- Accepts `DATABASE_URL` with either `postgres://...` or `postgresql+psycopg://...` prefix.
- Supports `VISION_PROVIDER` in `{"ollama", "gemini", "openai_compat", "mock"}`.
- Supports Google credentials via either `GOOGLE_SERVICE_ACCOUNT_FILE` path or `GOOGLE_CREDENTIALS_JSON` env var (for secret-only cloud hosts like Hugging Face Spaces), containing `"type": "service_account"` or `"type": "authorized_user"`.
- Supports optional `FAMILY_INVITE_CODE`: when non-empty, `POST /api/auth/signup` requires matching `invite_code`.
- Stateless container persistence: uploaded JPEG bytes are stored in PostgreSQL `meals.photo_data` (`BYTEA`) in addition to disk so photos survive ephemeral container rebuilds.

---

## 3. Endpoint Contracts

### 3.1 Health & Static PWA
- `GET /api/health` -> `200 {"status": "ok"}`
- Static assets under `STATIC_DIR` (`/assets/*`, `/manifest.webmanifest`, `/sw.js`, `/workbox-*.js`, `/icon.svg`) + SPA fallback to `index.html` for non-`/api/*` paths.

### 3.2 Authentication (`/api/auth/*`)
- `GET /api/auth/dev-options` -> `200 {"dev_quick_login": bool}`
- `POST /api/auth/dev-login` `{role: "mother"|"admin"}` -> `200 UserOut` + session cookie (`403` if `APP_ENV != "development"`)
- `POST /api/auth/signup` `{username, display_name, preferred_lang?, password}` -> `201 UserOut` + session cookie (always creates `role="mother"` family account; `409` duplicate username)
- `POST /api/auth/login` `{username, password}` -> `200 UserOut` + session cookie (`401` invalid, `403` inactive, `429` rate-limited)
- `POST /api/auth/logout` -> `200 {"status": "logged_out"}` + revokes `user_sessions.revoked_at` + clears cookie
- `GET /api/auth/me` -> `200 UserOut` (`401` if unauthenticated)
- `PATCH /api/auth/me/language` `{preferred_lang: "en"|"ta"}` -> `200 UserOut`
- `GET /api/auth/users` (admin) -> `200 list[UserOut]`
- `POST /api/auth/users` (admin) `{username, display_name, role, preferred_lang, password}` -> `201 UserOut` (`409` duplicate)
- `POST /api/auth/users/{id}/reset-password` (admin) `{password}` -> `200 {"status": "password_reset"}` + revokes active sessions

### 3.3 Meals & Photos (`/api/meals/*`)
- `POST /api/meals/analyze-upload` (multipart: `photo`, `meal_category`, `user_notes?`, `recorded_at?`) -> `201 MealOut`
  - Validates `meal_category` in `{"breakfast", "lunch", "evening_snacks", "dinner", "other_snacks"}` (`400`).
  - Validates non-empty image `<= MAX_UPLOAD_BYTES` (`400`/`413`).
  - Runs configured `VisionProvider`; on provider error, still saves meal with `ai_status="failed"` and `ai_error`.
  - Spawns background Google Sheets upsert.
- `GET /api/meals?date=&month=&meal_category=&user_id=&limit=&offset=` -> `200 list[MealOut]`
  - Non-admins are restricted to `meal.user_id == current_user.id`.
- `GET /api/meals/{id}` -> `200 MealOut` (`403`/`404`)
- `GET /api/meals/{id}/photo` -> `200 image/jpeg` with `Cache-Control: private, max-age=3600`
- `PUT /api/meals/{id}` `{meal_category?, recorded_at?, user_notes?, items?}` -> `200 MealOut`
  - Replaces `meal_items`, sets `ai_status="corrected"` when `items` supplied, updates `updated_at`, triggers background Sheets sync.
- `POST /api/meals/{id}/reanalyze` -> `200 MealOut`
- `DELETE /api/meals/{id}` -> `204` + removes JPEG file + background Sheets row deletion.

### 3.4 Analytics, Reports & Sheets (`/api/*`)
- `GET /api/analytics/daily?date=YYYY-MM-DD&user_id=` (authenticated, scoped by role)
- `GET /api/analytics/weekly?end_date=YYYY-MM-DD&user_id=` (admin)
- `GET /api/analytics/monthly?month=YYYY-MM&user_id=` (admin)
- `GET /api/reports/monthly.pdf?month=YYYY-MM&user_id=` (admin) -> `200 application/pdf` (`%PDF-`) containing executive summary, MoM comparison, category bar chart, top foods, missing data counts, non-medical observations, and medical disclaimer.
- `GET /api/integrations/sheets/status` (admin) -> `{enabled, spreadsheet_id, worksheet_name, credentials_file_present}`
- `POST /api/integrations/sheets/sync` (admin) -> `{enabled, synced, failed, message?}`

---

## 4. Acceptance Criteria

1. `cargo test` passes unit tests covering: Argon2id + HMAC session tokens, rate limiter, vision JSON fence-stripping + category normalization + low-confidence flagging, image EXIF stripping + resize, analytics totals/MoM deltas, PDF `%PDF-` header generation, and Sheets row formatting.
2. Live container test with `foodtrack-server` connected to the existing PostgreSQL 16 database passes full parity checks (`GET /api/health`, `dev-login`, `analyze-upload` with real photo -> Gemini, `PUT` correction, daily/weekly/monthly analytics, `monthly.pdf`, Google Sheets sync, `DELETE`, and SPA serving).
3. Oracle Cloud deployment bundle (`Dockerfile.rust`, `deploy/DEPLOYMENT.md`) builds a minimal single-binary image targeting low-RAM Oracle Always Free VMs.
