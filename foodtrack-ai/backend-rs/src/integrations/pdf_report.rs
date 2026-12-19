use std::io::BufWriter;

use printpdf::{BuiltinFont, Color, Mm, PdfDocument, PdfLayerReference, Point, Polygon, Rgb};

use crate::meals::analytics::MonthlyAnalytics;

fn category_label(cat: &str) -> &str {
    match cat {
        "protein_rich" => "Protein",
        "carbohydrate_rich" => "Carbs",
        "fibre_rich" => "Fibre",
        "fruits" => "Fruits",
        "vegetables" => "Veg",
        "dairy" => "Dairy",
        "fat_rich" => "Fat",
        _ => cat,
    }
}

pub fn build_observations(report: &MonthlyAnalytics) -> Vec<String> {
    if report.total_meals_recorded == 0 {
        return vec!["No meals were recorded in this month.".to_string()];
    }
    let mut obs = Vec::new();
    let avg = &report.averages_per_logged_day;
    let missing = &report.missing_data;

    if report.meal_consistency_pct < 70.0 {
        obs.push(format!(
            "Logging consistency was {}% ({} of {} days). Capturing missed days improves trend accuracy.",
            report.meal_consistency_pct, report.days_with_meals, report.days_in_scope
        ));
    } else {
        obs.push(format!(
            "Meal logging consistency was strong at {}% ({} of {} days).",
            report.meal_consistency_pct, report.days_with_meals, report.days_in_scope
        ));
    }

    if avg.fruit_servings < 1.5 {
        obs.push(format!(
            "Estimated fruit intake averaged {} servings/day; consider adding whole seasonal fruits if suitable.",
            avg.fruit_servings
        ));
    }
    if avg.vegetable_servings < 2.5 {
        obs.push(format!(
            "Estimated vegetable intake averaged {} servings/day; an extra poriyal, kootu, or salad adds variety.",
            avg.vegetable_servings
        ));
    }
    if avg.fibre_g < 20.0 {
        obs.push(format!(
            "Estimated fibre averaged {} g/day; legumes, sundal, whole grains, and vegetables help raise fibre.",
            avg.fibre_g
        ));
    }
    if avg.protein_g < 40.0 {
        obs.push(format!(
            "Estimated protein averaged {} g/day; dal, sambar, curd, paneer, eggs, or sundal help boost protein.",
            avg.protein_g
        ));
    }
    if missing.items_missing_nutrition > 0 || missing.uncertain_items_count > 0 {
        obs.push(format!(
            "{} food items flagged uncertain and {} items had incomplete nutrition estimates.",
            missing.uncertain_items_count, missing.items_missing_nutrition
        ));
    }
    obs
}

fn draw_rect(layer: &PdfLayerReference, x: f32, y: f32, w: f32, h: f32, rgb: (f32, f32, f32)) {
    let rect = Polygon {
        rings: vec![vec![
            (Point::new(Mm(x), Mm(y)), false),
            (Point::new(Mm(x + w), Mm(y)), false),
            (Point::new(Mm(x + w), Mm(y + h)), false),
            (Point::new(Mm(x), Mm(y + h)), false),
        ]],
        mode: printpdf::path::PaintMode::Fill,
        winding_order: printpdf::path::WindingOrder::NonZero,
    };
    layer.set_fill_color(Color::Rgb(Rgb::new(rgb.0, rgb.1, rgb.2, None)));
    layer.add_polygon(rect);
}

pub fn build_monthly_pdf(report: &MonthlyAnalytics, display_name: &str) -> Result<Vec<u8>, String> {
    let title = format!("FoodTrack AI Monthly Report - {}", report.month);
    let (doc, page1, layer1) = PdfDocument::new(&title, Mm(210.0), Mm(297.0), "Layer 1");
    let layer = doc.get_page(page1).get_layer(layer1);

    let font_regular = doc
        .add_builtin_font(BuiltinFont::Helvetica)
        .map_err(|e| format!("PDF font error: {e}"))?;
    let font_bold = doc
        .add_builtin_font(BuiltinFont::HelveticaBold)
        .map_err(|e| format!("PDF bold font error: {e}"))?;

    let dark_green = (0.106, 0.263, 0.196);
    let mid_green = (0.184, 0.490, 0.357);
    let dark_text = (0.067, 0.094, 0.153);
    let muted_text = (0.294, 0.333, 0.388);
    let row_alt = (0.96, 0.97, 0.96);

    // Header
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_green.0, dark_green.1, dark_green.2, None)));
    layer.use_text(
        format!("FoodTrack AI - Monthly Nutrition Report ({})", report.month),
        17.0,
        Mm(16.0),
        Mm(278.0),
        &font_bold,
    );

    layer.set_fill_color(Color::Rgb(Rgb::new(muted_text.0, muted_text.1, muted_text.2, None)));
    layer.use_text(
        format!("Profile: {display_name} | Timezone: Asia/Kolkata"),
        10.0,
        Mm(16.0),
        Mm(270.0),
        &font_regular,
    );
    layer.use_text(
        "Notice: Photo-based nutrition values are approximate estimates, not medical diagnoses. Consult a qualified professional for medical diet guidance.",
        8.0,
        Mm(16.0),
        Mm(263.0),
        &font_regular,
    );

    // 1. Executive Summary Table
    let mut y = 252.0f32;
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_green.0, dark_green.1, dark_green.2, None)));
    layer.use_text("1. Executive Summary", 12.0, Mm(16.0), Mm(y), &font_bold);
    y -= 6.0;

    draw_rect(&layer, 16.0, y - 5.0, 178.0, 7.0, dark_green);
    layer.set_fill_color(Color::Rgb(Rgb::new(1.0, 1.0, 1.0, None)));
    layer.use_text("Metric", 9.0, Mm(18.0), Mm(y - 3.0), &font_bold);
    layer.use_text("This Month", 9.0, Mm(92.0), Mm(y - 3.0), &font_bold);
    layer.use_text(
        format!("Vs {}", report.previous_month_comparison.previous_month),
        9.0,
        Mm(144.0),
        Mm(y - 3.0),
        &font_bold,
    );
    y -= 7.0;

    let avg = &report.averages_per_logged_day;
    let d = &report.previous_month_comparison.deltas;
    let summary_rows = [
        (
            "Total Meals Recorded".to_string(),
            report.total_meals_recorded.to_string(),
            format!("{:+}", d.meals_delta),
        ),
        (
            "Meal Consistency".to_string(),
            format!("{}% ({} days)", report.meal_consistency_pct, report.days_with_meals),
            format!("{:+.1}%", d.consistency_delta_pct),
        ),
        (
            "Food Variety (Unique Items)".to_string(),
            report.food_variety_count.to_string(),
            "-".to_string(),
        ),
        (
            "Avg Daily Protein (g)".to_string(),
            format!("{}", avg.protein_g),
            format!("{:+.1} g", d.protein_avg_delta_g),
        ),
        (
            "Avg Daily Carbs (g)".to_string(),
            format!("{}", avg.carbs_g),
            format!("{:+.1} g", d.carbs_avg_delta_g),
        ),
        (
            "Avg Daily Fibre (g)".to_string(),
            format!("{}", avg.fibre_g),
            format!("{:+.1} g", d.fibre_avg_delta_g),
        ),
        (
            "Avg Daily Fruit Servings".to_string(),
            format!("{}", avg.fruit_servings),
            format!("{:+.2}", d.fruit_avg_delta),
        ),
        (
            "Avg Daily Veg Servings".to_string(),
            format!("{}", avg.vegetable_servings),
            format!("{:+.2}", d.vegetable_avg_delta),
        ),
    ];

    for (idx, (metric, cur, delta)) in summary_rows.iter().enumerate() {
        if idx % 2 == 1 {
            draw_rect(&layer, 16.0, y - 5.0, 178.0, 6.0, row_alt);
        }
        layer.set_fill_color(Color::Rgb(Rgb::new(dark_text.0, dark_text.1, dark_text.2, None)));
        layer.use_text(metric, 9.0, Mm(18.0), Mm(y - 3.5), &font_regular);
        layer.use_text(cur, 9.0, Mm(92.0), Mm(y - 3.5), &font_regular);
        layer.use_text(delta, 9.0, Mm(144.0), Mm(y - 3.5), &font_regular);
        y -= 6.0;
    }

    // 2. Category Bar Chart
    y -= 8.0;
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_green.0, dark_green.1, dark_green.2, None)));
    layer.use_text("2. Food-Category Distribution (Item Count)", 12.0, Mm(16.0), Mm(y), &font_bold);
    y -= 38.0;

    let max_cnt = report
        .category_distribution
        .iter()
        .map(|c| c.count)
        .max()
        .unwrap_or(1)
        .max(1) as f32;
    for (idx, entry) in report.category_distribution.iter().enumerate() {
        let bx = 20.0 + (idx as f32) * 24.0;
        let bar_h = ((entry.count as f32) / max_cnt) * 28.0;
        if bar_h > 0.0 {
            draw_rect(&layer, bx, y + 5.0, 14.0, bar_h, mid_green);
        }
        layer.set_fill_color(Color::Rgb(Rgb::new(dark_text.0, dark_text.1, dark_text.2, None)));
        layer.use_text(
            format!("{}", entry.count),
            8.0,
            Mm(bx + 4.0),
            Mm(y + 6.5 + bar_h),
            &font_bold,
        );
        layer.use_text(
            category_label(&entry.category),
            8.0,
            Mm(bx),
            Mm(y),
            &font_regular,
        );
    }

    // 3. Most Frequently Logged Foods
    y -= 10.0;
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_green.0, dark_green.1, dark_green.2, None)));
    layer.use_text("3. Most Frequently Logged Foods", 12.0, Mm(16.0), Mm(y), &font_bold);
    y -= 6.0;
    if report.top_foods.is_empty() {
        layer.set_fill_color(Color::Rgb(Rgb::new(muted_text.0, muted_text.1, muted_text.2, None)));
        layer.use_text("No food items logged for this month.", 9.0, Mm(18.0), Mm(y), &font_regular);
        y -= 6.0;
    } else {
        for food in report.top_foods.iter().take(6) {
            layer.set_fill_color(Color::Rgb(Rgb::new(dark_text.0, dark_text.1, dark_text.2, None)));
            layer.use_text(
                format!("- {} ({}x)", food.name_en, food.count),
                9.0,
                Mm(18.0),
                Mm(y),
                &font_regular,
            );
            y -= 5.0;
        }
    }

    // 4. Data Gaps
    y -= 4.0;
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_green.0, dark_green.1, dark_green.2, None)));
    layer.use_text("4. Missing Nutritional Information & Data Gaps", 12.0, Mm(16.0), Mm(y), &font_bold);
    y -= 6.0;
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_text.0, dark_text.1, dark_text.2, None)));
    layer.use_text(
        format!(
            "Days without records: {} | Missing main slots: {} | Incomplete nutrition: {} | Uncertain items: {}",
            report.missing_data.days_without_records_count,
            report.missing_data.missing_main_meals_count,
            report.missing_data.items_missing_nutrition,
            report.missing_data.uncertain_items_count
        ),
        9.0,
        Mm(18.0),
        Mm(y),
        &font_regular,
    );

    // 5. Observations
    y -= 9.0;
    layer.set_fill_color(Color::Rgb(Rgb::new(dark_green.0, dark_green.1, dark_green.2, None)));
    layer.use_text("5. Observations & Areas for Improvement", 12.0, Mm(16.0), Mm(y), &font_bold);
    y -= 6.0;
    for bullet in build_observations(report) {
        layer.set_fill_color(Color::Rgb(Rgb::new(dark_text.0, dark_text.1, dark_text.2, None)));
        layer.use_text(format!("* {bullet}"), 8.5, Mm(18.0), Mm(y), &font_regular);
        y -= 5.2;
    }

    let mut buf = BufWriter::new(Vec::new());
    doc.save(&mut buf).map_err(|e| format!("PDF write failed: {e}"))?;
    buf.into_inner().map_err(|e| format!("PDF buffer error: {e}"))
}
