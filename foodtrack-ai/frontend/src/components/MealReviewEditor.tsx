import { useState } from "react";
import { AlertTriangle, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import {
  MEAL_CATEGORY_LABELS,
  NUTRITION_CATEGORY_LABELS,
  t,
} from "../i18n/translations";
import type { Lang, Meal, MealCategory, MealItem, NutritionCategory } from "../types";

interface MealReviewEditorProps {
  meal: Meal;
  lang: Lang;
  simpleMode?: boolean;
  onUpdated: (meal: Meal) => void;
  onDeleted: (mealId: string) => void;
  onClose?: () => void;
}

const ALL_CATEGORIES: NutritionCategory[] = [
  "protein_rich",
  "carbohydrate_rich",
  "fibre_rich",
  "fruits",
  "vegetables",
  "dairy",
  "fat_rich",
];

const MEAL_SLOTS: MealCategory[] = [
  "breakfast",
  "lunch",
  "evening_snacks",
  "dinner",
  "other_snacks",
];

function emptyItem(): MealItem {
  return {
    name_en: "",
    name_ta: "",
    is_mixed_dish: false,
    observed_components: [],
    portion_text: "",
    portion_uncertainty: "medium",
    confidence: null,
    is_uncertain: false,
    uncertainty_reason: "",
    categories: [],
    protein_g: null,
    carbs_g: null,
    fat_g: null,
    fibre_g: null,
    fruit_servings: null,
    vegetable_servings: null,
    is_user_corrected: true,
  };
}

function parseNullableNumber(val: string): number | null {
  if (val.trim() === "") return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function MealReviewEditor({
  meal,
  lang,
  simpleMode = false,
  onUpdated,
  onDeleted,
  onClose,
}: MealReviewEditorProps) {
  const [mealCategory, setMealCategory] = useState<MealCategory>(meal.meal_category);
  const [userNotes, setUserNotes] = useState(meal.user_notes);
  const [items, setItems] = useState<MealItem[]>(() =>
    meal.items.map((item) => ({ ...item }))
  );
  const [showNutritionDetails, setShowNutritionDetails] = useState(!simpleMode);
  const [saving, setSaving] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  function updateItem(index: number, patch: Partial<MealItem>) {
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, ...patch, is_user_corrected: true } : item
      )
    );
    setSavedNotice(false);
  }

  function toggleCategory(index: number, cat: NutritionCategory) {
    const target = items[index];
    const exists = target.categories.includes(cat);
    const next = exists
      ? target.categories.filter((c) => c !== cat)
      : [...target.categories, cat];
    updateItem(index, { categories: next });
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
    setSavedNotice(false);
  }

  async function handleSave() {
    const validItems = items.filter((it) => it.name_en.trim().length > 0 || it.name_ta.trim().length > 0).map((it) => ({
      ...it,
      name_en: it.name_en.trim() || it.name_ta.trim(),
    }));
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const updated = await api.updateMeal(meal.id, {
        meal_category: mealCategory,
        user_notes: userNotes,
        items: validItems,
      });
      setItems(updated.items.map((i) => ({ ...i })));
      setSavedNotice(true);
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes");
    } finally {
      setSaving(false);
    }
  }

  async function handleReanalyze() {
    setReanalyzing(true);
    setError(null);
    try {
      const refreshed = await api.reanalyzeMeal(meal.id);
      setItems(refreshed.items.map((i) => ({ ...i })));
      onUpdated(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI analysis failed");
    } finally {
      setReanalyzing(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(lang === "ta" ? "இந்த உணவை நீக்கவா?" : "Delete this meal record?")) {
      return;
    }
    setSaving(true);
    try {
      await api.deleteMeal(meal.id);
      onDeleted(meal.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete meal");
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h3 style={{ margin: 0 }}>{t("reviewTitle", lang)}</h3>
        {onClose && (
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {lang === "ta" ? "மூடு" : "Close"}
          </button>
        )}
      </div>

      <div style={{ marginTop: 12, marginBottom: 12 }}>
        <img src={meal.photo_url} alt="Uploaded food" className="preview-img" />
      </div>

      {!simpleMode && (
        <div className="notice" style={{ marginBottom: 12 }}>
          {meal.ai_disclaimer || t("approxNotice", lang)}
        </div>
      )}

      {meal.ai_status === "failed" && meal.ai_error && (
        <div className="error-box">
          {simpleMode
            ? lang === "ta"
              ? "AI உணவை அடையாளம் காண முடியவில்லை. கீழே உணவுப் பெயரைச் சேர்க்கவும்."
              : "Could not identify foods automatically. You can type the food name below."
            : `AI could not analyze this photo automatically (${meal.ai_error}). You can add foods manually below or tap Re-run AI.`}
        </div>
      )}

      {error && <div className="error-box">{error}</div>}
      {savedNotice && (
        <div className="badge badge-ok" style={{ marginBottom: 10, padding: "6px 12px" }}>
          {lang === "ta" ? "சேமிக்கப்பட்டது!" : "Meal saved!"}
        </div>
      )}

      <div style={{ marginBottom: 14 }}>
        <label className="label" style={{ fontSize: "0.95rem", color: "var(--primary)" }}>
          {t("step1SelectMeal", lang)}
        </label>
        <div className="meal-grid" style={{ marginBottom: 10 }}>
          {MEAL_SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              className={`meal-chip ${mealCategory === slot ? "active" : ""}`}
              onClick={() => {
                setMealCategory(slot);
                setSavedNotice(false);
              }}
            >
              {MEAL_CATEGORY_LABELS[slot][lang]}
            </button>
          ))}
        </div>
        <input
          className="input"
          value={userNotes}
          onChange={(e) => {
            setUserNotes(e.target.value);
            setSavedNotice(false);
          }}
          placeholder={t("notesPlaceholder", lang)}
        />
      </div>

      {simpleMode ? (
        <div style={{ marginBottom: 14 }}>
          <label className="label">
            {lang === "ta" ? "கண்டறியப்பட்ட உணவுகள்" : "Foods in this photo"}
          </label>
          <div style={{ display: "grid", gap: 8 }}>
            {items.map((item, idx) => (
              <div
                key={item.id ?? `simple-${idx}`}
                style={{ display: "flex", gap: 8, alignItems: "center" }}
              >
                <input
                  className="input"
                  value={lang === "ta" && item.name_ta ? item.name_ta : item.name_en}
                  onChange={(e) =>
                    lang === "ta"
                      ? updateItem(idx, {
                          name_ta: e.target.value,
                          name_en: item.name_en || e.target.value,
                        })
                      : updateItem(idx, { name_en: e.target.value })
                  }
                  placeholder={lang === "ta" ? "உணவுப் பெயர்" : "Food name"}
                />
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ minHeight: 42, padding: "0 12px" }}
                  onClick={() => removeItem(idx)}
                  aria-label="Remove food"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 36, fontSize: "0.86rem", padding: "6px 12px" }}
              onClick={() => setShowNutritionDetails((prev) => !prev)}
            >
              {t("nutritionDetailsToggle", lang)} ({showNutritionDetails ? "−" : "+"})
            </button>
          </div>

          {items.map((item, idx) => (
            <div
              key={item.id ?? `new-${idx}`}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 12,
                padding: 12,
                marginBottom: 12,
                background: "#fafcfa",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {item.is_uncertain && (
                    <span className="badge badge-warn">
                      <AlertTriangle size={13} />
                      {t("uncertainBadge", lang)}
                    </span>
                  )}
                  {item.is_mixed_dish && (
                    <span className="badge badge-info">{t("mixedDishBadge", lang)}</span>
                  )}
                  {item.confidence !== null && (
                    <span className="badge badge-ok">
                      {Math.round(item.confidence * 100)}% conf.
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.82rem" }}
                  onClick={() => removeItem(idx)}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {item.uncertainty_reason && (
                <div style={{ fontSize: "0.82rem", color: "#92400e", marginBottom: 8 }}>
                  {item.uncertainty_reason}
                </div>
              )}

              {item.observed_components.length > 0 && (
                <div style={{ fontSize: "0.82rem", color: "var(--muted)", marginBottom: 8 }}>
                  <strong>{lang === "ta" ? "காணப்பட்டவை:" : "Observed:"}</strong>{" "}
                  {item.observed_components.join(", ")}
                </div>
              )}

              <div className="row-grid" style={{ marginBottom: 8 }}>
                <div>
                  <label className="label">{lang === "ta" ? "உணவுப் பெயர் (English)" : "Food Name (EN)"}</label>
                  <input
                    className="input"
                    value={item.name_en}
                    onChange={(e) => updateItem(idx, { name_en: e.target.value })}
                    placeholder="e.g. Idli"
                  />
                </div>
                <div>
                  <label className="label">{lang === "ta" ? "உணவுப் பெயர் (தமிழ்)" : "Food Name (TA)"}</label>
                  <input
                    className="input"
                    value={item.name_ta}
                    onChange={(e) => updateItem(idx, { name_ta: e.target.value })}
                    placeholder="எ.கா. இட்லி"
                  />
                </div>
              </div>

              <div className="row-grid" style={{ marginBottom: 8 }}>
                <div>
                  <label className="label">{lang === "ta" ? "அளவு" : "Estimated Portion"}</label>
                  <input
                    className="input"
                    value={item.portion_text}
                    onChange={(e) => updateItem(idx, { portion_text: e.target.value })}
                    placeholder="e.g. 2 idlis / 1 cup"
                  />
                </div>
                <div>
                  <label className="label">{lang === "ta" ? "அளவு நிச்சயமின்மை" : "Portion Uncertainty"}</label>
                  <select
                    className="select"
                    value={item.portion_uncertainty}
                    onChange={(e) =>
                      updateItem(idx, {
                        portion_uncertainty: e.target.value as "low" | "medium" | "high",
                      })
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              {showNutritionDetails && (
                <>
                  <div style={{ marginBottom: 8 }}>
                    <label className="label">{lang === "ta" ? "ஊட்டச்சத்து வகைகள்" : "Nutritional Categories"}</label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {ALL_CATEGORIES.map((cat) => {
                        const selected = item.categories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleCategory(idx, cat)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 999,
                              border: "1px solid var(--border)",
                              background: selected ? "var(--primary)" : "#ffffff",
                              color: selected ? "#ffffff" : "var(--text)",
                              fontSize: "0.78rem",
                              cursor: "pointer",
                            }}
                          >
                            {NUTRITION_CATEGORY_LABELS[cat][lang]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="row-grid">
                    <div>
                      <label className="label">{t("protein", lang)} (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        className="input"
                        value={item.protein_g ?? ""}
                        onChange={(e) => updateItem(idx, { protein_g: parseNullableNumber(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="label">{t("carbs", lang)} (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        className="input"
                        value={item.carbs_g ?? ""}
                        onChange={(e) => updateItem(idx, { carbs_g: parseNullableNumber(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="label">{t("fat", lang)} (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        className="input"
                        value={item.fat_g ?? ""}
                        onChange={(e) => updateItem(idx, { fat_g: parseNullableNumber(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="label">{t("fibre", lang)} (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        className="input"
                        value={item.fibre_g ?? ""}
                        onChange={(e) => updateItem(idx, { fibre_g: parseNullableNumber(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="label">{t("fruits", lang)}</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        className="input"
                        value={item.fruit_servings ?? ""}
                        onChange={(e) =>
                          updateItem(idx, { fruit_servings: parseNullableNumber(e.target.value) })
                        }
                      />
                    </div>
                    <div>
                      <label className="label">{t("vegetables", lang)}</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        className="input"
                        value={item.vegetable_servings ?? ""}
                        onChange={(e) =>
                          updateItem(idx, { vegetable_servings: parseNullableNumber(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setItems((prev) => [...prev, emptyItem()])}
        >
          <Plus size={18} />
          {t("addMissingFood", lang)}
        </button>

        {!simpleMode && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleReanalyze}
            disabled={reanalyzing}
          >
            <RefreshCw size={18} />
            {reanalyzing ? "..." : t("reanalyze", lang)}
          </button>
        )}

        <button
          type="button"
          className="btn btn-primary"
          style={simpleMode ? { flex: 1, minHeight: 52 } : undefined}
          onClick={handleSave}
          disabled={saving}
        >
          <Save size={18} />
          {saving ? "..." : t("saveCorrections", lang)}
        </button>

        <button
          type="button"
          className="btn btn-danger"
          onClick={handleDelete}
          disabled={saving}
        >
          <Trash2 size={18} />
          {simpleMode ? (lang === "ta" ? "நீக்கு" : "Delete") : t("deleteMeal", lang)}
        </button>
      </div>
    </div>
  );
}
