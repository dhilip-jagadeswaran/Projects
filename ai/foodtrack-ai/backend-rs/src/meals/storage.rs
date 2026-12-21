use std::{
    io::Cursor,
    path::{Path, PathBuf},
};

use chrono::{DateTime, Datelike, Utc};
use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, ImageReader};
use uuid::Uuid;

use crate::error::AppError;

const MAX_IMAGE_DIMENSION: u32 = 1600;

pub fn normalize_to_jpeg(max_bytes: usize, raw_bytes: &[u8]) -> Result<Vec<u8>, AppError> {
    if raw_bytes.is_empty() {
        return Err(AppError::bad_request("Empty file uploaded"));
    }
    if raw_bytes.len() > max_bytes {
        return Err(AppError::payload_too_large(format!(
            "Image exceeds maximum size of {} MB",
            max_bytes / (1024 * 1024)
        )));
    }

    let img = ImageReader::new(Cursor::new(raw_bytes))
        .with_guessed_format()
        .map_err(|_| AppError::bad_request("Unsupported or corrupted image file"))?
        .decode()
        .map_err(|_| AppError::bad_request("Unsupported or corrupted image file"))?;

    let resized = if img.width() > MAX_IMAGE_DIMENSION || img.height() > MAX_IMAGE_DIMENSION {
        img.resize(MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION, FilterType::Lanczos3)
    } else {
        img
    };

    let rgb = resized.to_rgb8();
    let mut encoded = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut encoded, 85);
    encoder
        .encode(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(|e| AppError::internal(format!("JPEG encode failed: {e}")))?;

    Ok(encoded)
}

pub fn save_jpeg_bytes(
    upload_dir: &Path,
    jpeg_bytes: &[u8],
    recorded_at: DateTime<Utc>,
) -> Result<String, AppError> {
    let rel_path = format!(
        "{:04}/{:02}/{}.jpg",
        recorded_at.year(),
        recorded_at.month(),
        Uuid::new_v4()
    );
    std::fs::create_dir_all(upload_dir)
        .map_err(|e| AppError::internal(format!("Cannot create upload dir: {e}")))?;
    let root = upload_dir
        .canonicalize()
        .map_err(|e| AppError::internal(format!("Cannot resolve upload dir: {e}")))?;
    let dest = root.join(&rel_path);
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| AppError::internal(format!("Cannot create upload subdir: {e}")))?;
    }
    std::fs::write(&dest, jpeg_bytes)
        .map_err(|e| AppError::internal(format!("Cannot write photo: {e}")))?;

    Ok(rel_path)
}

pub fn save_uploaded_photo(
    upload_dir: &Path,
    max_bytes: usize,
    raw_bytes: &[u8],
    recorded_at: DateTime<Utc>,
) -> Result<String, AppError> {
    let jpeg = normalize_to_jpeg(max_bytes, raw_bytes)?;
    save_jpeg_bytes(upload_dir, &jpeg, recorded_at)
}

pub fn resolve_photo_path(upload_dir: &Path, relative_path: &str) -> Result<PathBuf, AppError> {
    let root = upload_dir
        .canonicalize()
        .map_err(|_| AppError::not_found("Photo directory not found"))?;
    let candidate = root.join(relative_path);
    let resolved = candidate
        .canonicalize()
        .map_err(|_| AppError::not_found("Photo file not found"))?;
    if !resolved.starts_with(&root) {
        return Err(AppError::forbidden("Invalid photo path"));
    }
    if !resolved.is_file() {
        return Err(AppError::not_found("Photo file not found"));
    }
    Ok(resolved)
}

pub fn delete_photo_file(upload_dir: &Path, relative_path: &str) {
    if let Ok(path) = resolve_photo_path(upload_dir, relative_path) {
        let _ = std::fs::remove_file(path);
    }
}
