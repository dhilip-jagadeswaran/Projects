---
title: FoodTrack AI
emoji: 🍛
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# FoodTrack AI — Hugging Face Spaces + Neon PostgreSQL Guide (Zero Credit Card)

## 1. Create a Free PostgreSQL Database (No Credit Card)
1. Go to [Neon](https://neon.tech/) (or [Supabase](https://supabase.com/)) and sign in with GitHub/Google.
2. Create a free project/database (500 MB free, no credit card).
3. Copy the PostgreSQL connection string (`postgresql://user:pass@ep-....neon.tech/neondb?sslmode=require`).

## 2. Create a Hugging Face Space (No Credit Card)
1. Go to [Hugging Face Spaces](https://huggingface.co/new-space).
2. Name: `foodtrack-ai` | SDK: **Docker** (Blank template) | Hardware: **CPU basic (16 GB RAM, Free)** | Visibility: **Public** (required so your mother's Android phone can open the `.hf.space` URL directly without logging into a Hugging Face account; FoodTrack AI's own login + `FAMILY_INVITE_CODE` protects your family data).
3. Push this repo to your Space (`Dockerfile.hf` renamed to `Dockerfile`, and this file as `README.md` in the Space root).

## 3. Add Space Secrets (Settings -> Variables and secrets)
Add these **Secrets**:
- `DATABASE_URL` = your Neon connection string (`postgres://...?sslmode=require`)
- `SECRET_KEY` = random 64-char hex string (`openssl rand -hex 32`)
- `MOTHER_PASSWORD` = mother's password
- `ADMIN_PASSWORD` = your admin password
- `FAMILY_INVITE_CODE` = secret code (e.g. `family-2026`) so strangers cannot sign up
- `GEMINI_API_KEY` = your Gemini API key
- `GOOGLE_CREDENTIALS_JSON` = paste the contents of `credentials/google-service-account.json` (single-line or multi-line JSON)

Add these **Variables**:
- `APP_ENV` = `production`
- `APP_TIMEZONE` = `Asia/Kolkata`
- `COOKIE_SECURE` = `true`
- `ALLOWED_ORIGINS` = `https://<your-hf-username>-foodtrack-ai.hf.space`
- `MOTHER_USERNAME` = `amma`
- `MOTHER_DISPLAY_NAME` = `Amma`
- `ADMIN_USERNAME` = `admin`
- `ADMIN_DISPLAY_NAME` = `Admin`
- `VISION_PROVIDER` = `gemini`
- `GEMINI_MODEL` = `gemini-flash-lite-latest`
- `GEMINI_FALLBACK_MODEL` = `gemini-2.5-flash-lite`
- `GEMINI_TIMEOUT_SECONDS` = `15`
- `GOOGLE_SHEETS_ENABLED` = `true`
- `GOOGLE_SHEETS_SPREADSHEET_ID` = `1IOXPcDD9L6XUekZNNCtCSUp9lwv24l16KYtP-aV8KOw`
- `GOOGLE_SHEETS_WORKSHEET_NAME` = `Meals`

## 4. Open Directly on Mother's Android Phone
Once the Space shows **Running**, open the direct Space URL (`https://<your-hf-username>-foodtrack-ai.hf.space`, NOT the `huggingface.co/spaces/...` wrapper) in Android Chrome -> sign in -> tap **Install App** to add FoodTrack AI to her home screen!
