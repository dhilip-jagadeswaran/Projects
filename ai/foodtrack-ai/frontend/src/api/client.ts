import type {
  DailyAnalytics,
  Lang,
  Meal,
  MealCategory,
  MealItem,
  MonthlyAnalytics,
  User,
  WeeklyAnalytics,
} from "../types";

async function request<T>(url: string, init?: RequestInit, timeoutMs = 45000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "include",
      signal: controller.signal,
      ...init,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Request timed out. Please try again.");
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  me: () => request<User>("/api/auth/me"),

  login: (username: string, password: string) =>
    request<User>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),

  signup: (payload: {
    username: string;
    display_name: string;
    preferred_lang: Lang;
    password: string;
    invite_code?: string;
  }) =>
    request<User>("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  listUsers: () => request<User[]>("/api/auth/users"),

  devOptions: () =>
    request<{ dev_quick_login: boolean; invite_required?: boolean }>("/api/auth/dev-options"),

  devLogin: (role: "mother" | "admin") =>
    request<User>("/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    }),

  logout: () => request<{ status: string }>("/api/auth/logout", { method: "POST" }),

  updateLanguage: (preferred_lang: Lang) =>
    request<User>("/api/auth/me/language", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferred_lang }),
    }),

  uploadAndAnalyzeMeal: (photo: File, mealCategory: MealCategory, userNotes: string) => {
    const form = new FormData();
    form.append("photo", photo);
    form.append("meal_category", mealCategory);
    form.append("user_notes", userNotes);
    return request<Meal>("/api/meals/analyze-upload", {
      method: "POST",
      body: form,
    });
  },

  listMeals: (params?: { date?: string; month?: string; user_id?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set("date", params.date);
    if (params?.month) qs.set("month", params.month);
    if (params?.user_id) qs.set("user_id", params.user_id);
    if (params?.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Meal[]>(`/api/meals${suffix}`);
  },

  getMeal: (mealId: string) => request<Meal>(`/api/meals/${mealId}`),

  updateMeal: (
    mealId: string,
    payload: {
      meal_category?: MealCategory;
      user_notes?: string;
      items?: MealItem[];
    }
  ) =>
    request<Meal>(`/api/meals/${mealId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  reanalyzeMeal: (mealId: string) =>
    request<Meal>(`/api/meals/${mealId}/reanalyze`, { method: "POST" }),

  deleteMeal: (mealId: string) =>
    request<void>(`/api/meals/${mealId}`, { method: "DELETE" }),

  dailyAnalytics: (date?: string, userId?: string) => {
    const qs = new URLSearchParams();
    if (date) qs.set("date", date);
    if (userId) qs.set("user_id", userId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<DailyAnalytics>(`/api/analytics/daily${suffix}`);
  },

  weeklyAnalytics: (endDate?: string, userId?: string) => {
    const qs = new URLSearchParams();
    if (endDate) qs.set("end_date", endDate);
    if (userId) qs.set("user_id", userId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<WeeklyAnalytics>(`/api/analytics/weekly${suffix}`);
  },

  monthlyAnalytics: (month?: string, userId?: string) => {
    const qs = new URLSearchParams();
    if (month) qs.set("month", month);
    if (userId) qs.set("user_id", userId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<MonthlyAnalytics>(`/api/analytics/monthly${suffix}`);
  },

  sheetsStatus: () =>
    request<{
      enabled: boolean;
      spreadsheet_id: string;
      worksheet_name: string;
      credentials_file_present: boolean;
    }>("/api/integrations/sheets/status"),

  syncSheets: () =>
    request<{ enabled: boolean; synced: number; failed: number; message?: string }>(
      "/api/integrations/sheets/sync",
      { method: "POST" }
    ),

  monthlyPdfUrl: (month: string, userId?: string) => {
    const qs = new URLSearchParams({ month });
    if (userId) qs.set("user_id", userId);
    return `/api/reports/monthly.pdf?${qs.toString()}`;
  },
};
