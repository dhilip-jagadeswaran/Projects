#!/usr/bin/env bash
set -euo pipefail

# Deploy FoodTrack AI (Rust backend + PostgreSQL + Caddy HTTPS) onto an Oracle Cloud VM via SSH.
# Usage: ./deploy/oracle-deploy.sh ubuntu@<ORACLE_VM_PUBLIC_IP> [path/to/ssh_key.pem]

REMOTE_TARGET="${1:-}"
SSH_KEY="${2:-}"

if [[ -z "$REMOTE_TARGET" ]]; then
  echo "Usage: $0 <user@oracle-vm-ip> [ssh-key-path]"
  exit 1
fi

SSH_OPTS=(-o StrictHostKeyChecking=accept-new)
if [[ -n "$SSH_KEY" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY")
fi

echo "==> Syncing FoodTrack AI files to $REMOTE_TARGET:~/foodtrack-ai..."
rsync -avz --delete \
  --exclude '.git' \
  --exclude 'backend/.venv' \
  --exclude 'backend-rs/target' \
  --exclude 'frontend/node_modules' \
  --exclude 'frontend/dist' \
  --exclude 'data/' \
  --exclude 'backups/' \
  --exclude '.env' \
  --exclude 'secrets/' \
  -e "ssh ${SSH_OPTS[*]}" \
  ./ "$REMOTE_TARGET:~/foodtrack-ai/"

echo "==> Starting production Rust + PostgreSQL + Caddy stack on $REMOTE_TARGET..."
ssh "${SSH_OPTS[@]}" "$REMOTE_TARGET" 'bash -s' << 'REMOTE_CMD'
set -euo pipefail
cd ~/foodtrack-ai
if [[ ! -f .env ]]; then
  echo "ERROR: .env missing on remote VM. Copy .env.example to .env and set DOMAIN_NAME, passwords, and API keys."
  exit 1
fi
chmod 600 .env
DOCKERFILE=Dockerfile.rust docker compose up -d --build
docker compose ps
REMOTE_CMD

echo "==> Deployment complete."
