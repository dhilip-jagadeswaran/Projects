import { describe, expect, it } from "vitest";
import {
  MEAL_CATEGORY_LABELS,
  NUTRITION_CATEGORY_LABELS,
  UI_TEXT,
} from "./translations";

describe("bilingual translations", () => {
  it("provides both English and Tamil for all UI keys and categories", () => {
    for (const [key, val] of Object.entries(UI_TEXT)) {
      expect(val.en.length, `${key}.en`).toBeGreaterThan(0);
      expect(val.ta.length, `${key}.ta`).toBeGreaterThan(0);
    }
    for (const [key, val] of Object.entries(MEAL_CATEGORY_LABELS)) {
      expect(val.en.length, `${key}.en`).toBeGreaterThan(0);
      expect(val.ta.length, `${key}.ta`).toBeGreaterThan(0);
    }
    for (const [key, val] of Object.entries(NUTRITION_CATEGORY_LABELS)) {
      expect(val.en.length, `${key}.en`).toBeGreaterThan(0);
      expect(val.ta.length, `${key}.ta`).toBeGreaterThan(0);
    }
  });
});
