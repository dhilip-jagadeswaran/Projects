import type { Lang, MealCategory, NutritionCategory } from "../types";

export const MEAL_CATEGORY_LABELS: Record<MealCategory, Record<Lang, string>> = {
  breakfast: { en: "Breakfast", ta: "காலை உணவு" },
  lunch: { en: "Lunch", ta: "மதிய உணவு" },
  evening_snacks: { en: "Evening Snacks", ta: "மாலை சிற்றுண்டி" },
  dinner: { en: "Dinner", ta: "இரவு உணவு" },
  other_snacks: { en: "Other Snacks", ta: "பிற சிற்றுண்டிகள்" },
};

export const NUTRITION_CATEGORY_LABELS: Record<NutritionCategory, Record<Lang, string>> = {
  protein_rich: { en: "Protein-rich", ta: "புரதம் நிறைந்தவை" },
  carbohydrate_rich: { en: "Carb-rich", ta: "மாவுச்சத்து" },
  fibre_rich: { en: "Fibre-rich", ta: "நார்ச்சத்து" },
  fruits: { en: "Fruits", ta: "பழங்கள்" },
  vegetables: { en: "Vegetables", ta: "காய்கறிகள்" },
  dairy: { en: "Dairy", ta: "பால் பொருட்கள்" },
  fat_rich: { en: "Fat-rich", ta: "கொழுப்பு நிறைந்தவை" },
};

export const UI_TEXT = {
  appName: { en: "FoodTrack AI", ta: "உணவு கண்காணிப்பு AI" },
  loginTitle: { en: "Sign in to FoodTrack AI", ta: "உள்நுழையவும்" },
  signupTitle: { en: "Create Family Account", ta: "குடும்ப கணக்கு உருவாக்கவும்" },
  createAccountTab: { en: "New Family Member? Sign Up", ta: "புதிய உறுப்பினரா? பதிவு செய்க" },
  backToLoginTab: { en: "Already have an account? Sign In", ta: "ஏற்கனவே கணக்கு உள்ளதா? உள்நுழைக" },
  displayName: { en: "Your Name", ta: "உங்கள் பெயர்" },
  username: { en: "Username", ta: "பயனர்பெயர்" },
  password: { en: "Password", ta: "கடவுச்சொல்" },
  signIn: { en: "Sign In", ta: "உள்நுழை" },
  signUpAndEnter: { en: "Create Account & Enter", ta: "கணக்கு உருவாக்கி உள்நுழை" },
  inviteCode: { en: "Family Invite Code", ta: "குடும்ப அழைப்பு குறியீடு" },
  logout: { en: "Logout", ta: "வெளியேறு" },
  motherGreeting: {
    en: "Take a photo of your meal — AI handles the rest.",
    ta: "உங்கள் உணவின் புகைப்படத்தை எடுக்கவும் — AI மற்றதை கவனிக்கும்.",
  },
  step1SelectMeal: { en: "When did you eat this food?", ta: "இது எந்த நேரத்து உணவு?" },
  step2TakePhoto: { en: "Tap to Take a Food Photo", ta: "உணவின் புகைப்படம் எடுக்க தட்டவும்" },
  takePhotoBtn: { en: "Take Food Photo", ta: "புகைப்படம் எடு" },
  galleryBtn: { en: "Choose from Gallery", ta: "கேலரியில் தேர்வு செய்" },
  notesPlaceholder: {
    en: "Optional note (e.g., less oil, homemade)",
    ta: "குறிப்பு (விரும்பினால், எ.கா: குறைந்த எண்ணெய்)",
  },
  uploadAndAnalyze: { en: "Upload & Analyze", ta: "பதிவேற்றி பகுப்பாய்வு செய்" },
  analyzing: { en: "Uploading & analyzing your photo...", ta: "புகைப்படம் பதிவேற்றி AI பகுப்பாய்வு செய்கிறது..." },
  reviewTitle: { en: "Confirm Meal Time & Foods", ta: "உணவு நேரம் மற்றும் உணவுகளை உறுதிப்படுத்தவும்" },
  saveCorrections: { en: "Confirm & Save Meal", ta: "உறுதிப்படுத்தி சேமி" },
  nutritionDetailsToggle: { en: "Edit nutrition details", ta: "ஊட்டச்சத்து விவரங்களைத் திருத்து" },
  addMissingFood: { en: "+ Add Missing Food", ta: "+ விடுபட்ட உணவைச் சேர்" },
  deleteMeal: { en: "Delete Meal", ta: "உணவை நீக்கு" },
  reanalyze: { en: "Re-run AI", ta: "மீண்டும் பகுப்பாய்வு செய்" },
  uncertainBadge: { en: "Needs Review", ta: "சரிபார்ப்பு தேவை" },
  mixedDishBadge: { en: "Mixed Dish", ta: "கலவை உணவு" },
  approxNotice: {
    en: "Note: Photo-based nutrition values are approximate estimates, not medical measurements.",
    ta: "குறிப்பு: புகைப்படம் மூலம் கணக்கிடப்படும் ஊட்டச்சத்து மதிப்புகள் தோராயமானவை மட்டுமே.",
  },
  todaysMeals: { en: "Today's Recorded Meals", ta: "இன்று பதிவு செய்யப்பட்ட உணவுகள்" },
  noMealsToday: { en: "No meals recorded today yet.", ta: "இன்று இன்னும் உணவுகள் பதிவு செய்யப்படவில்லை." },
  protein: { en: "Protein", ta: "புரதம்" },
  carbs: { en: "Carbs", ta: "மாவுச்சத்து" },
  fat: { en: "Fat", ta: "கொழுப்பு" },
  fibre: { en: "Fibre", ta: "நார்ச்சத்து" },
  fruits: { en: "Fruit Servings", ta: "பழ அளவு" },
  vegetables: { en: "Veg Servings", ta: "காய்கறி அளவு" },
  dailyTab: { en: "Daily", ta: "தினசரி" },
  weeklyMonthlyTab: { en: "Weekly & Monthly", ta: "வார / மாத" },
  historyTab: { en: "Meal History", ta: "உணவு வரலாறு" },
  downloadPdf: { en: "Download Monthly PDF", ta: "மாதாந்திர PDF பதிவிறக்கு" },
  syncSheets: { en: "Sync Google Sheets", ta: "Google Sheets ஒத்திசை" },
  uploadTab: { en: "Record Meal", ta: "உணவு பதிவு" },
} as const;

export function t(key: keyof typeof UI_TEXT, lang: Lang): string {
  return UI_TEXT[key][lang];
}
