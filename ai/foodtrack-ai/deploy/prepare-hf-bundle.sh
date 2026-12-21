#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-./hf-space-bundle}"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

rsync -a \
  --exclude '.git' \
  --exclude '.env' \
  --exclude 'secrets/' \
  --exclude 'credentials/' \
  --exclude 'data/' \
  --exclude 'backups/' \
  --exclude 'backend/' \
  --exclude 'backend-rs/target' \
  --exclude 'frontend/node_modules' \
  --exclude 'frontend/dist' \
  --exclude 'hf-space-bundle' \
  ./ "$OUT_DIR/"

cp Dockerfile.hf "$OUT_DIR/Dockerfile"
cp deploy/huggingface-README.md "$OUT_DIR/README.md"
rm -f "$OUT_DIR/Dockerfile.hf" "$OUT_DIR/Dockerfile.rust"

echo "Prepared clean Hugging Face Space bundle at: $OUT_DIR"
echo "Next:"
echo "  cd $OUT_DIR && git init && git add . && git commit -m 'Deploy FoodTrack AI'"
echo "  git remote add hf https://huggingface.co/spaces/<YOUR_HF_USER>/foodtrack-ai"
echo "  git push -f hf main"
