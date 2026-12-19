# FoodTrack AI

A mobile-first, bilingual (English / தமிழ்) family food-tracking Progressive Web App (PWA) with AI food recognition, manual correction workflow, daily/weekly/monthly analytics, Google Sheets sync, and monthly PDF reports.

## Key Capabilities

- **Mother's Mobile-First Flow**: Installable Android PWA with 1-tap meal category selection, direct camera/gallery upload, AI food recognition (South Indian / Tamil food aware), and simple review/correction before saving.
- **Role-Based Auth**: Separate Mother (`mother`) and Admin (`admin`) accounts with Argon2id password hashing, revocable PostgreSQL sessions in HTTP-only cookies, and login rate limiting.
- **Private Family Photos**: EXIF/GPS metadata is stripped on upload and photos are served only to authenticated owners/admins via `/api/meals/{id}/photo`.
- **Honest AI Vision**: Structured JSON validation, confidence scores, portion uncertainty, mixed-dish separation, and no fabricated nutrition values.
- **Admin Dashboard**: Daily meal timeline, missing-meal alerts, 7-day & monthly Recharts graphs, month-over-month comparisons, Google Sheets sync, and downloadable monthly PDF reports.

## Quick Local Run (Docker)

1. Copy `.env.example` to `.env` and set strong passwords plus `VISION_PROVIDER=mock` (or point `OLLAMA_BASE_URL` to your Ollama host):
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL + App in local HTTP dev mode:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
   ```
3. Open `http://localhost:8080` in your browser.

## Installing on Mother's Android Phone

1. Open your HTTPS domain (e.g. `https://foodtrack.yourdomain.com`) in **Google Chrome** on her Android phone.
2. Sign in once with her account (the session lasts 30 days via secure cookie).
3. Tap **"Install App"** in the header (or Chrome menu -> **Add to Home screen / Install app**).
4. FoodTrack AI now appears as a full-screen mobile app icon on her home screen.

## Development & Tests

- Backend tests: `cd backend && .venv/bin/pytest -v`
- Frontend build & tests: `cd frontend && npm run build && npm test`
- Production deployment guide: [deploy/DEPLOYMENT.md](deploy/DEPLOYMENT.md)
