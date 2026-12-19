import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { api } from "../api/client";
import { MealReviewEditor } from "../components/MealReviewEditor";
import {
  MEAL_CATEGORY_LABELS,
  NUTRITION_CATEGORY_LABELS,
  t,
} from "../i18n/translations";
import { MotherHome } from "../mother/MotherHome";
import type {
  DailyAnalytics,
  Lang,
  Meal,
  MonthlyAnalytics,
  User,
  WeeklyAnalytics,
} from "../types";

interface AdminDashboardProps {
  lang: Lang;
}

type AdminTab = "daily" | "trends" | "history" | "upload";

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function currentMonthIso(): string {
  return todayIso().slice(0, 7);
}

export function AdminDashboard({ lang }: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>("daily");
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthIso);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [users, setUsers] = useState<User[]>([]);

  const [daily, setDaily] = useState<DailyAnalytics | null>(null);
  const [weekly, setWeekly] = useState<WeeklyAnalytics | null>(null);
  const [monthly, setMonthly] = useState<MonthlyAnalytics | null>(null);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);

  const [sheetsMsg, setSheetsMsg] = useState<string | null>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listUsers().then(setUsers).catch(() => undefined);
  }, []);

  async function loadDaily(dateStr: string, uid = selectedUserId) {
    try {
      setDaily(await api.dailyAnalytics(dateStr, uid || undefined));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load daily data");
    }
  }

  async function loadTrends(monthStr: string, uid = selectedUserId) {
    try {
      const [w, m] = await Promise.all([
        api.weeklyAnalytics(todayIso(), uid || undefined),
        api.monthlyAnalytics(monthStr, uid || undefined),
      ]);
      setWeekly(w);
      setMonthly(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trends");
    }
  }

  async function loadHistory(monthStr: string, uid = selectedUserId) {
    try {
      setMeals(
        await api.listMeals({
          month: monthStr,
          user_id: uid || undefined,
          limit: 100,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load meals");
    }
  }

  useEffect(() => {
    setError(null);
    if (tab === "daily") loadDaily(selectedDate, selectedUserId);
    if (tab === "trends") loadTrends(selectedMonth, selectedUserId);
    if (tab === "history") loadHistory(selectedMonth, selectedUserId);
  }, [tab, selectedDate, selectedMonth, selectedUserId]);

  async function handleSyncSheets() {
    setSyncingSheets(true);
    setSheetsMsg(null);
    try {
      const res = await api.syncSheets();
      if (!res.enabled) {
        setSheetsMsg(res.message || "Google Sheets integration is disabled in .env");
      } else {
        setSheetsMsg(`Synced ${res.synced} meals (${res.failed} failed).`);
      }
    } catch (err) {
      setSheetsMsg(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingSheets(false);
    }
  }

  async function openMealEditor(mealId: string) {
    try {
      const meal = await api.getMeal(mealId);
      setEditingMeal(meal);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load meal");
    }
  }

  return (
    <div>
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "daily" ? "active" : ""}`}
          onClick={() => setTab("daily")}
        >
          {t("dailyTab", lang)}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "trends" ? "active" : ""}`}
          onClick={() => setTab("trends")}
        >
          {t("weeklyMonthlyTab", lang)}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "history" ? "active" : ""}`}
          onClick={() => setTab("history")}
        >
          {t("historyTab", lang)}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "upload" ? "active" : ""}`}
          onClick={() => setTab("upload")}
        >
          {t("uploadTab", lang)}
        </button>
        {users.length > 0 && tab !== "upload" && (
          <select
            className="select"
            style={{ width: "auto", minWidth: 150, marginLeft: "auto" }}
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            aria-label="Filter by family member"
          >
            <option value="">All Family</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.display_name} ({u.username})
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="error-box">{error}</div>}

      {editingMeal && (
        <MealReviewEditor
          meal={editingMeal}
          lang={lang}
          onUpdated={(updated) => {
            setEditingMeal(updated);
            loadDaily(selectedDate);
            loadTrends(selectedMonth);
            loadHistory(selectedMonth);
          }}
          onDeleted={() => {
            setEditingMeal(null);
            loadDaily(selectedDate);
            loadTrends(selectedMonth);
            loadHistory(selectedMonth);
          }}
          onClose={() => setEditingMeal(null)}
        />
      )}

      {tab === "daily" && (
        <div>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{t("dailyTab", lang)}</h3>
              <input
                type="date"
                className="input"
                style={{ width: "auto" }}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>

            {daily && (
              <>
                <div className="stats-grid">
                  <div className="stat-box">
                    <div className="stat-label">{lang === "ta" ? "பதிவுகள்" : "Meals Recorded"}</div>
                    <div className="stat-val">{daily.meals_recorded}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">{t("fruits", lang)}</div>
                    <div className="stat-val">{daily.totals.fruit_servings}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">{t("vegetables", lang)}</div>
                    <div className="stat-val">{daily.totals.vegetable_servings}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">{t("protein", lang)}</div>
                    <div className="stat-val">{daily.totals.protein_g} g</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">{t("carbs", lang)}</div>
                    <div className="stat-val">{daily.totals.carbs_g} g</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">{t("fibre", lang)}</div>
                    <div className="stat-val">{daily.totals.fibre_g} g</div>
                  </div>
                </div>

                {daily.missing_main_meals.length > 0 && (
                  <div className="notice" style={{ marginBottom: 10 }}>
                    <strong>{lang === "ta" ? "விடுபட்ட உணவு:" : "Missing main meals:"}</strong>{" "}
                    {daily.missing_main_meals.map((m) => MEAL_CATEGORY_LABELS[m][lang]).join(", ")}
                  </div>
                )}

                {(daily.uncertain_items_count > 0 || daily.items_missing_nutrition > 0) && (
                  <div className="notice" style={{ marginBottom: 10 }}>
                    Uncertain items: {daily.uncertain_items_count} | Items missing macro estimates:{" "}
                    {daily.items_missing_nutrition}
                  </div>
                )}

                <h4>{lang === "ta" ? "தினசரி வரிசை" : "Daily Meal Timeline"}</h4>
                {daily.timeline.length === 0 ? (
                  <p style={{ color: "var(--muted)" }}>No meals recorded for {daily.date}.</p>
                ) : (
                  <div style={{ display: "grid", gap: 10 }}>
                    {daily.timeline.map((entry) => (
                      <div
                        key={entry.id}
                        style={{
                          display: "flex",
                          gap: 12,
                          border: "1px solid var(--border)",
                          borderRadius: 12,
                          padding: 10,
                          alignItems: "center",
                        }}
                      >
                        <img
                          src={entry.photo_url}
                          alt={entry.meal_category}
                          style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover" }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700 }}>
                            {MEAL_CATEGORY_LABELS[entry.meal_category][lang]} · {entry.time_label}
                          </div>
                          <div style={{ fontSize: "0.86rem", color: "var(--muted)" }}>
                            {entry.items.map((i) => i.name_en).join(", ") || "No items parsed"}
                          </div>
                          <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: 2 }}>
                            P: {entry.totals.protein_g}g | C: {entry.totals.carbs_g}g | Fibre:{" "}
                            {entry.totals.fibre_g}g | Veg: {entry.totals.vegetable_servings}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => openMealEditor(entry.id)}
                        >
                          {lang === "ta" ? "திருத்து" : "Review"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === "trends" && (
        <div>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h3 style={{ margin: 0 }}>{t("weeklyMonthlyTab", lang)}</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input
                  type="month"
                  className="input"
                  style={{ width: "auto" }}
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                />
                <a
                  href={api.monthlyPdfUrl(selectedMonth, selectedUserId || undefined)}
                  download={`foodtrack-report-${selectedMonth}.pdf`}
                  className="btn btn-primary"
                  style={{ textDecoration: "none" }}
                >
                  <Download size={18} />
                  {t("downloadPdf", lang)}
                </a>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSyncSheets}
                  disabled={syncingSheets}
                >
                  <RefreshCw size={18} />
                  {syncingSheets ? "..." : t("syncSheets", lang)}
                </button>
              </div>
            </div>
            {sheetsMsg && (
              <div className="notice" style={{ marginTop: 10 }}>
                {sheetsMsg}
              </div>
            )}
          </div>

          {monthly && (
            <>
              <div className="card">
                <h4 style={{ marginTop: 0 }}>
                  Monthly Overview ({monthly.month}) — vs {monthly.previous_month_comparison.previous_month}
                </h4>
                <div className="stats-grid">
                  <div className="stat-box">
                    <div className="stat-label">Total Meals</div>
                    <div className="stat-val">{monthly.total_meals_recorded}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                      {monthly.previous_month_comparison.deltas.meals_delta >= 0 ? "+" : ""}
                      {monthly.previous_month_comparison.deltas.meals_delta} vs prev
                    </div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Consistency</div>
                    <div className="stat-val">{monthly.meal_consistency_pct}%</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                      {monthly.days_with_meals}/{monthly.days_in_scope} days
                    </div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Food Variety</div>
                    <div className="stat-val">{monthly.food_variety_count}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Avg Daily Fruit</div>
                    <div className="stat-val">{monthly.averages_per_logged_day.fruit_servings}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Avg Daily Veg</div>
                    <div className="stat-val">{monthly.averages_per_logged_day.vegetable_servings}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Avg Protein / Fibre</div>
                    <div className="stat-val">
                      {monthly.averages_per_logged_day.protein_g}g / {monthly.averages_per_logged_day.fibre_g}g
                    </div>
                  </div>
                </div>

                <div className="notice">
                  Missing days: {monthly.missing_data.days_without_records_count} | Missing main meal slots:{" "}
                  {monthly.missing_data.missing_main_meals_count} | Uncertain items:{" "}
                  {monthly.missing_data.uncertain_items_count}
                </div>
              </div>

              {weekly && (
                <div className="card">
                  <h4 style={{ marginTop: 0 }}>
                    Last 7 Days ({weekly.start_date} to {weekly.end_date}) — Fruit, Veg & Macros
                  </h4>
                  <div style={{ width: "100%", height: 260 }}>
                    <ResponsiveContainer>
                      <BarChart data={weekly.days}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="label" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="fruit_servings" name="Fruit Servings" fill="#e07a38" />
                        <Bar dataKey="vegetable_servings" name="Veg Servings" fill="#2d6a4f" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="card">
                <h4 style={{ marginTop: 0 }}>Monthly Protein & Fibre Trend (Daily Estimates)</h4>
                <div style={{ width: "100%", height: 260 }}>
                  <ResponsiveContainer>
                    <LineChart data={monthly.daily_series}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="day" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="protein_g" name="Protein (g)" stroke="#1b4332" strokeWidth={2} />
                      <Line type="monotone" dataKey="fibre_g" name="Fibre (g)" stroke="#d97706" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card">
                <h4 style={{ marginTop: 0 }}>Food-Category Distribution</h4>
                <div style={{ width: "100%", height: 250 }}>
                  <ResponsiveContainer>
                    <BarChart
                      data={monthly.category_distribution.map((c) => ({
                        name: NUTRITION_CATEGORY_LABELS[c.category][lang],
                        count: c.count,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Items" fill="#1b4332" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>{t("historyTab", lang)}</h3>
            <input
              type="month"
              className="input"
              style={{ width: "auto" }}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            />
          </div>
          {meals.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>No meals recorded in {selectedMonth}.</p>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {meals.map((meal) => (
                <div
                  key={meal.id}
                  style={{
                    display: "flex",
                    gap: 12,
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: 10,
                    alignItems: "center",
                  }}
                >
                  <img
                    src={meal.photo_url}
                    alt={meal.meal_category}
                    style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover" }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700 }}>
                      {MEAL_CATEGORY_LABELS[meal.meal_category][lang]} ·{" "}
                      {new Date(meal.recorded_at).toLocaleString()}
                    </div>
                    <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
                      {meal.items.map((i) => i.name_en).join(", ") || "No items"}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => openMealEditor(meal.id)}
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "upload" && <MotherHome lang={lang} isAdmin />}
    </div>
  );
}
