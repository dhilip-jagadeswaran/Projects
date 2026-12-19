import { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, Loader2, Trash2 } from "lucide-react";
import { api } from "../api/client";
import { MealReviewEditor } from "../components/MealReviewEditor";
import { MEAL_CATEGORY_LABELS, t } from "../i18n/translations";
import type { DailyAnalytics, Lang, Meal, MealCategory } from "../types";

interface MotherHomeProps {
  lang: Lang;
  isAdmin?: boolean;
}

function suggestMealCategory(): MealCategory {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 15) return "lunch";
  if (hour >= 15 && hour < 19) return "evening_snacks";
  return "dinner";
}

export function MotherHome({ lang, isAdmin = false }: MotherHomeProps) {
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [activeMeal, setActiveMeal] = useState<Meal | null>(null);
  const [daily, setDaily] = useState<DailyAnalytics | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  async function refreshToday() {
    try {
      const data = await api.dailyAnalytics();
      setDaily(data);
    } catch {
      // non-fatal on initial load
    }
  }

  useEffect(() => {
    refreshToday();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function handlePhotoSelected(file: File | undefined) {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
    setUploading(true);
    setError(null);
    setSavedBanner(false);

    try {
      // Upload immediately using a time-based initial slot; user confirms/changes the meal time next.
      const meal = await api.uploadAndAnalyzeMeal(file, suggestMealCategory(), "");
      setActiveMeal(meal);
      await refreshToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      URL.revokeObjectURL(localPreview);
      setPreviewUrl(null);
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  }

  async function openExistingMeal(mealId: string) {
    try {
      const meal = await api.getMeal(mealId);
      setActiveMeal(meal);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load meal");
    }
  }

  async function deleteRecordedMeal(mealId: string) {
    if (!window.confirm(lang === "ta" ? "இந்த உணவை நீக்கவா?" : "Delete this recorded meal?")) {
      return;
    }
    try {
      await api.deleteMeal(mealId);
      await refreshToday();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete meal");
    }
  }

  return (
    <div>
      {activeMeal ? (
        <MealReviewEditor
          meal={activeMeal}
          lang={lang}
          simpleMode={!isAdmin}
          onUpdated={(updated) => {
            if (!isAdmin) {
              setActiveMeal(null);
              setSavedBanner(true);
            } else {
              setActiveMeal(updated);
            }
            refreshToday();
          }}
          onDeleted={() => {
            setActiveMeal(null);
            setSavedBanner(false);
            refreshToday();
          }}
          onClose={() => setActiveMeal(null)}
        />
      ) : (
        <div className="card">
          {savedBanner && (
            <div className="badge badge-ok" style={{ marginBottom: 12, padding: "8px 14px", fontSize: "0.95rem" }}>
              {lang === "ta" ? "உணவு சேமிக்கப்பட்டது!" : "Meal saved!"}
            </div>
          )}
          <p style={{ marginTop: 0, fontSize: "1.05rem", color: "var(--muted)" }}>
            {t("motherGreeting", lang)}
          </p>

          {error && <div className="error-box">{error}</div>}

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={(e) => handlePhotoSelected(e.target.files?.[0])}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => handlePhotoSelected(e.target.files?.[0])}
          />

          {uploading ? (
            <div style={{ textAlign: "center", padding: "12px 0" }}>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Uploading meal"
                  className="preview-img"
                  style={{ marginBottom: 12 }}
                />
              )}
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: "1.05rem",
                  fontWeight: 600,
                  color: "var(--primary)",
                }}
              >
                <Loader2 size={22} />
                {t("analyzing", lang)}
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              <button
                type="button"
                className="btn btn-primary btn-full"
                style={{ minHeight: 72, fontSize: "1.18rem" }}
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera size={28} />
                {t("takePhotoBtn", lang)}
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-full"
                style={{ minHeight: 52, fontSize: "1rem" }}
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImageIcon size={20} />
                {t("galleryBtn", lang)}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{t("todaysMeals", lang)}</h3>
        {!daily || daily.timeline.length === 0 ? (
          <p style={{ color: "var(--muted)", marginBottom: 0 }}>{t("noMealsToday", lang)}</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {daily.timeline.map((entry) => (
              <div
                key={entry.id}
                onClick={() => openExistingMeal(entry.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && openExistingMeal(entry.id)}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: 10,
                  cursor: "pointer",
                }}
              >
                <img
                  src={entry.photo_url}
                  alt={entry.meal_category}
                  style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover" }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700 }}>
                    {MEAL_CATEGORY_LABELS[entry.meal_category][lang]} · {entry.time_label}
                  </div>
                  <div style={{ fontSize: "0.86rem", color: "var(--muted)" }}>
                    {entry.items.length > 0
                      ? entry.items
                          .map((i) => (lang === "ta" && i.name_ta ? i.name_ta : i.name_en))
                          .join(", ")
                      : lang === "ta"
                        ? "உணவுப் பட்டியல் இல்லை (தொட்டு சேர்க்கவும்)"
                        : "No items yet (tap to edit)"}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ minHeight: 38, padding: "0 10px" }}
                  aria-label="Delete meal"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteRecordedMeal(entry.id);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
