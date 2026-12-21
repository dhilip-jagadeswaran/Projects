export type Lang = "en" | "ta";
export type Role = "mother" | "admin";
export type MealCategory =
  | "breakfast"
  | "lunch"
  | "evening_snacks"
  | "dinner"
  | "other_snacks";

export type NutritionCategory =
  | "protein_rich"
  | "carbohydrate_rich"
  | "fibre_rich"
  | "fruits"
  | "vegetables"
  | "dairy"
  | "fat_rich";

export interface User {
  id: string;
  username: string;
  display_name: string;
  role: Role;
  preferred_lang: Lang;
  is_active: boolean;
}

export interface MealItem {
  id?: string;
  sort_order?: number;
  name_en: string;
  name_ta: string;
  is_mixed_dish: boolean;
  observed_components: string[];
  portion_text: string;
  portion_uncertainty: "low" | "medium" | "high";
  confidence: number | null;
  is_uncertain: boolean;
  uncertainty_reason: string;
  categories: NutritionCategory[];
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fibre_g: number | null;
  fruit_servings: number | null;
  vegetable_servings: number | null;
  is_user_corrected: boolean;
}

export interface MealTotals {
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  fruit_servings: number;
  vegetable_servings: number;
  items_with_missing_nutrition: number;
}

export interface Meal {
  id: string;
  user_id: string;
  recorded_at: string;
  meal_category: MealCategory;
  photo_url: string;
  user_notes: string;
  ai_status: "pending" | "analyzed" | "failed" | "corrected";
  ai_model: string;
  ai_disclaimer: string;
  ai_error: string | null;
  sheets_synced_at: string | null;
  sheets_sync_error: string | null;
  created_at: string;
  updated_at: string;
  items: MealItem[];
  totals: MealTotals;
}

export interface DailyTimelineEntry {
  id: string;
  recorded_at: string;
  time_label: string;
  meal_category: MealCategory;
  ai_status: string;
  photo_url: string;
  user_notes: string;
  items: Array<{
    id: string;
    name_en: string;
    name_ta: string;
    portion_text: string;
    is_uncertain: boolean;
    categories: NutritionCategory[];
  }>;
  totals: MealTotals;
}

export interface DailyAnalytics {
  date: string;
  timezone: string;
  meals_recorded: number;
  food_items_consumed: number;
  totals: Omit<MealTotals, "items_with_missing_nutrition">;
  missing_main_meals: MealCategory[];
  items_missing_nutrition: number;
  uncertain_items_count: number;
  timeline: DailyTimelineEntry[];
}

export interface WeeklyDayPoint {
  date: string;
  label: string;
  meals_count: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  fruit_servings: number;
  vegetable_servings: number;
}

export interface WeeklyAnalytics {
  start_date: string;
  end_date: string;
  total_meals: number;
  days_with_meals: number;
  consistency_pct: number;
  days: WeeklyDayPoint[];
}

export interface MonthlyAnalytics {
  month: string;
  days_in_month: number;
  days_in_scope: number;
  total_meals_recorded: number;
  total_food_items: number;
  days_with_meals: number;
  meal_consistency_pct: number;
  food_variety_count: number;
  averages_per_logged_day: Omit<MealTotals, "items_with_missing_nutrition">;
  totals: Omit<MealTotals, "items_with_missing_nutrition">;
  category_distribution: Array<{ category: NutritionCategory; count: number }>;
  meal_slot_distribution: Array<{ meal_category: MealCategory; count: number }>;
  top_foods: Array<{ name_en: string; name_ta: string; count: number }>;
  missing_data: {
    missing_main_meals_count: number;
    days_without_records_count: number;
    days_without_records: string[];
    items_missing_nutrition: number;
    uncertain_items_count: number;
  };
  daily_series: Array<{
    date: string;
    day: number;
    meals_count: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fibre_g: number;
    fruit_servings: number;
    vegetable_servings: number;
  }>;
  previous_month_comparison: {
    previous_month: string;
    previous_total_meals: number;
    previous_consistency_pct: number;
    deltas: {
      meals_delta: number;
      consistency_delta_pct: number;
      protein_avg_delta_g: number;
      carbs_avg_delta_g: number;
      fibre_avg_delta_g: number;
      fruit_avg_delta: number;
      vegetable_avg_delta: number;
    };
  };
}
