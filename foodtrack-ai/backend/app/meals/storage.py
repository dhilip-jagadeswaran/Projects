import io
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import get_settings

MAX_IMAGE_DIMENSION = 1600


def save_uploaded_photo(raw_bytes: bytes, recorded_at: datetime | None = None) -> str:
    """Validate, EXIF-normalize, resize, and save an uploaded food photo as JPEG.

    Returns the relative path under UPLOAD_DIR.
    """
    settings = get_settings()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file uploaded")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum size of {settings.max_upload_bytes // (1024 * 1024)} MB",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            normalized = ImageOps.exif_transpose(img)
            if normalized.mode not in ("RGB", "L"):
                normalized = normalized.convert("RGB")
            elif normalized.mode == "L":
                normalized = normalized.convert("RGB")
            normalized.thumbnail((MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION), Image.Resampling.LANCZOS)

            stamp = (recorded_at or datetime.now(timezone.utc)).astimezone(timezone.utc)
            rel_path = Path(f"{stamp:%Y/%m}") / f"{uuid.uuid4()}.jpg"
            dest = (settings.upload_dir.resolve() / rel_path).resolve()
            dest.parent.mkdir(parents=True, exist_ok=True)
            # Re-encoding strips EXIF/GPS metadata to protect family privacy.
            normalized.save(dest, format="JPEG", quality=85, optimize=True)
            return rel_path.as_posix()
    except UnidentifiedImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported or corrupted image file",
        ) from exc


def resolve_photo_path(relative_path: str) -> Path:
    """Safely resolve a stored relative photo path inside UPLOAD_DIR."""
    upload_root = get_settings().upload_dir.resolve()
    target = (upload_root / relative_path).resolve()
    if upload_root not in target.parents:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid photo path")
    if not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo file not found")
    return target


def delete_photo_file(relative_path: str) -> None:
    """Best-effort deletion of a stored photo file."""
    upload_root = get_settings().upload_dir.resolve()
    target = (upload_root / relative_path).resolve()
    if upload_root in target.parents and target.is_file():
        target.unlink(missing_ok=True)
