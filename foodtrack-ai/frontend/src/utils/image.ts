const MAX_CLIENT_DIMENSION = 1600;

/**
 * Downscale large mobile camera photos in the browser before upload so
 * 4G uploads from Mother's phone stay fast and well under server limits.
 */
export async function preparePhotoForUpload(file: File): Promise<File> {
  if (file.size <= 800 * 1024) {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_CLIENT_DIMENSION / Math.max(bitmap.width, bitmap.height)
    );
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85)
    );
    if (!blob) {
      return file;
    }
    const baseName = file.name.replace(/\.[^.]+$/, "") || "meal";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}
