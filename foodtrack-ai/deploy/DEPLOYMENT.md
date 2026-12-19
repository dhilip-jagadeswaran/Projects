# FoodTrack AI — Production Deployment Guide (Oracle Cloud Always Free + Docker)

## 1. Server Preparation (Ubuntu / Oracle Linux VM)

1. Provision an Oracle Cloud Always Free VM (e.g., Ampere A1 ARM or AMD Micro) with Ubuntu 22.04/24.04.
2. Open inbound TCP ports **80** and **443** in both:
   - Oracle Cloud VCN Security List / Network Security Group
   - VM firewall (`ufw allow 80/tcp && ufw allow 443/tcp`)
3. Install Docker and Docker Compose plugin, and enable Docker on boot:
   ```bash
   sudo systemctl enable docker
   ```
4. Point an `A` DNS record for your domain (e.g., `foodtrack.yourdomain.com`) to the VM's public IP.

## 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:
- Set `DOMAIN_NAME=foodtrack.yourdomain.com`
- Set `ALLOWED_ORIGINS=https://foodtrack.yourdomain.com`
- Set `COOKIE_SECURE=true`
- Generate `SECRET_KEY` with `openssl rand -hex 32`
- Set strong `POSTGRES_PASSWORD`, `MOTHER_PASSWORD`, and `ADMIN_PASSWORD`

## 3. Choose Accurate AI Vision (Runs on Cloud Too)

Free-tier cloud VMs do not include a GPU. FoodTrack AI supports three zero-cost/low-cost vision setups in `.env`:

- **Option A — Free Cloud Vision API (`VISION_PROVIDER=gemini`, fastest on any tiny cloud VM)**:
  1. Create a free API key in Google AI Studio.
  2. Set `VISION_PROVIDER=gemini`, `GEMINI_API_KEY=<your-key>`, `GEMINI_MODEL=gemini-flash-latest`.
  3. Runs in ~1–2 seconds even on a 1 GB RAM cloud VM with top accuracy on South Indian foods (`idli`, `dosa`, `sambar`, `pongal`, `poriyal`, `kootu`, `sundal`).
- **Option B — Groq / OpenAI-Compatible Free Vision (`VISION_PROVIDER=openai_compat`)**:
  - Set `VISION_PROVIDER=openai_compat`, `OPENAI_COMPAT_BASE_URL=https://api.groq.com/openai/v1`, `OPENAI_COMPAT_API_KEY=<your-key>`, `OPENAI_COMPAT_MODEL=meta-llama/llama-4-scout-17b-16e-instruct`.
- **Option C — Open-Source Ollama (`VISION_PROVIDER=ollama`, 100% private)**:
  1. Best open-source accuracy: `ollama pull qwen3-vl:8b` (or `qwen2.5vl:7b`). For CPU-only 16–24 GB ARM cloud VMs (Oracle Always Free A1): `qwen3-vl:4b` or `gemma3:4b`.
  2. If Ollama runs on your home PC, connect privately to the cloud VM over **Tailscale** (`OLLAMA_BASE_URL=http://100.x.y.z:11434`) or an **SSH reverse tunnel**:
     ```bash
     autossh -M 0 -N -R 11434:localhost:11434 user@your-cloud-vm-ip
     ```
  Never expose port `11434` publicly without authentication.

## 4. Optional Google Sheets Integration

1. Create a Google Cloud Project, enable **Google Sheets API**, and create a **Service Account** JSON key.
2. Save the key to `./secrets/google-service-account.json` (`chmod 600 ./secrets/google-service-account.json`).
3. Create a Google Sheet and share it (Editor access) with the service account's `client_email`.
4. Set `GOOGLE_SHEETS_ENABLED=true` and `GOOGLE_SHEETS_SPREADSHEET_ID=<sheet-id>` in `.env`.

## 5. Launch Production Stack (Rust Backend)

From your local machine (1-command sync & deploy via SSH to your Oracle Cloud VM):
```bash
./deploy/oracle-deploy.sh ubuntu@<ORACLE_VM_PUBLIC_IP> ~/.ssh/oracle_key.pem
```

Or directly on the Oracle Cloud VM:
```bash
DOCKERFILE=Dockerfile.rust docker compose up -d --build
```

Caddy automatically obtains and renews a Let's Encrypt TLS certificate for `$DOMAIN_NAME`.
Because all services use `restart: unless-stopped`, the stack starts automatically after a VM reboot.

## 6. Automated Daily Backups

```bash
chmod +x deploy/backup.sh
# Run daily at 2:30 AM via crontab -e:
30 2 * * * cd /path/to/foodtrack-ai && ./deploy/backup.sh /path/to/backups >> /var/log/foodtrack-backup.log 2>&1
```
