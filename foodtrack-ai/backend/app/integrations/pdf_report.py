import io

from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

CATEGORY_LABELS = {
    "protein_rich": "Protein-rich",
    "carbohydrate_rich": "Carbohydrate-rich",
    "fibre_rich": "Fibre-rich",
    "fruits": "Fruits",
    "vegetables": "Vegetables",
    "dairy": "Dairy",
    "fat_rich": "Fat-rich",
}


def _build_observations(report: dict) -> list[str]:
    """Generate factual, non-medical observations from monthly nutrition metrics."""
    obs: list[str] = []
    avg = report["averages_per_logged_day"]
    missing = report["missing_data"]
    total_meals = report["total_meals_recorded"]

    if total_meals == 0:
        return ["No meals were recorded in this month."]

    if report["meal_consistency_pct"] < 70:
        obs.append(
            f"Logging consistency was {report['meal_consistency_pct']}% "
            f"({report['days_with_meals']} of {report['days_in_scope']} days). "
            "Capturing missed days can improve trend accuracy."
        )
    else:
        obs.append(
            f"Meal logging consistency was strong at {report['meal_consistency_pct']}% "
            f"({report['days_with_meals']} of {report['days_in_scope']} days)."
        )

    if avg["fruit_servings"] < 1.5:
        obs.append(
            f"Estimated fruit intake averaged {avg['fruit_servings']} servings per logged day; "
            "consider adding whole seasonal fruits as snacks if suitable for personal dietary needs."
        )
    if avg["vegetable_servings"] < 2.5:
        obs.append(
            f"Estimated vegetable intake averaged {avg['vegetable_servings']} servings per logged day; "
            "including an extra poriyal, kootu, or salad portion can increase daily variety."
        )
    if avg["fibre_g"] < 20.0:
        obs.append(
            f"Estimated fibre averaged {avg['fibre_g']} g per logged day; "
            "legumes, sundal, whole grains, and vegetables can help raise dietary fibre."
        )
    if avg["protein_g"] < 40.0:
        obs.append(
            f"Estimated protein averaged {avg['protein_g']} g per logged day; "
            "dal, sambar, curd, paneer, eggs, or sundal are common ways to add protein."
        )
    if missing["items_missing_nutrition"] > 0 or missing["uncertain_items_count"] > 0:
        obs.append(
            f"{missing['uncertain_items_count']} food items were flagged as uncertain and "
            f"{missing['items_missing_nutrition']} items had incomplete nutrition estimates."
        )

    return obs


def _category_bar_chart(category_dist: list[dict]) -> Drawing:
    drawing = Drawing(460, 170)
    drawing.add(String(0, 155, "Food-Category Distribution (Item Count)", fontSize=10, fontName="Helvetica-Bold"))

    chart = VerticalBarChart()
    chart.x = 35
    chart.y = 30
    chart.height = 110
    chart.width = 410
    chart.data = [[entry["count"] for entry in category_dist]]
    chart.categoryAxis.categoryNames = [
        CATEGORY_LABELS.get(entry["category"], entry["category"]).replace("-rich", "")
        for entry in category_dist
    ]
    chart.categoryAxis.labels.fontSize = 7
    chart.categoryAxis.labels.angle = 15
    chart.valueAxis.valueMin = 0
    chart.valueAxis.labels.fontSize = 8
    chart.bars[0].fillColor = colors.HexColor("#2f7d5b")
    drawing.add(chart)
    return drawing


def _weekly_fruit_veg_chart(daily_series: list[dict]) -> Drawing:
    drawing = Drawing(460, 170)
    drawing.add(String(0, 155, "Daily Fruit & Vegetable Servings Trend", fontSize=10, fontName="Helvetica-Bold"))

    # Group into 4-5 day buckets or show first 15/31 days cleanly
    chart = VerticalBarChart()
    chart.x = 35
    chart.y = 28
    chart.height = 110
    chart.width = 410
    chart.data = [
        [entry["fruit_servings"] for entry in daily_series],
        [entry["vegetable_servings"] for entry in daily_series],
    ]
    chart.categoryAxis.categoryNames = [
        str(entry["day"]) if entry["day"] % 3 == 1 else "" for entry in daily_series
    ]
    chart.categoryAxis.labels.fontSize = 7
    chart.valueAxis.valueMin = 0
    chart.valueAxis.labels.fontSize = 8
    chart.bars[0].fillColor = colors.HexColor("#e07a38")
    chart.bars[1].fillColor = colors.HexColor("#2f7d5b")
    drawing.add(chart)
    return drawing


def build_monthly_pdf(report: dict, display_name: str = "Mother") -> bytes:
    """Render a monthly nutrition PDF report from monthly analytics data."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"FoodTrack AI Monthly Report - {report['month']}",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle", parent=styles["Title"], textColor=colors.HexColor("#1b4332"), fontSize=18
    )
    h2_style = ParagraphStyle(
        "SectionHeader",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#1b4332"),
        spaceBefore=10,
        spaceAfter=4,
    )
    note_style = ParagraphStyle(
        "Disclaimer", parent=styles["Normal"], fontSize=8.5, textColor=colors.HexColor("#4b5563")
    )

    story = [
        Paragraph(f"FoodTrack AI — Monthly Nutrition Report ({report['month']})", title_style),
        Paragraph(f"Profile: {display_name} | Timezone: Asia/Kolkata", styles["Normal"]),
        Spacer(1, 4 * mm),
        Paragraph(
            "<b>Important Notice:</b> All nutrition values in this report are approximate photo-based "
            "estimates, not laboratory measurements or medical diagnoses. Any dietary changes should "
            "account for personal health requirements and be reviewed with a qualified professional.",
            note_style,
        ),
        Spacer(1, 4 * mm),
        Paragraph("1. Executive Summary", h2_style),
    ]

    avg = report["averages_per_logged_day"]
    comp = report["previous_month_comparison"]
    deltas = comp["deltas"]
    missing = report["missing_data"]

    summary_rows = [
        ["Metric", "This Month", f"Vs {comp['previous_month']}"],
        ["Total Meals Recorded", str(report["total_meals_recorded"]), f"{deltas['meals_delta']:+d}"],
        [
            "Meal Consistency",
            f"{report['meal_consistency_pct']}% ({report['days_with_meals']} days)",
            f"{deltas['consistency_delta_pct']:+.1f}%",
        ],
        ["Food Variety (Unique Items)", str(report["food_variety_count"]), "-"],
        ["Avg Daily Protein (g)", f"{avg['protein_g']}", f"{deltas['protein_avg_delta_g']:+.1f} g"],
        ["Avg Daily Carbs (g)", f"{avg['carbs_g']}", f"{deltas['carbs_avg_delta_g']:+.1f} g"],
        ["Avg Daily Fibre (g)", f"{avg['fibre_g']}", f"{deltas['fibre_avg_delta_g']:+.1f} g"],
        ["Avg Daily Fruit Servings", f"{avg['fruit_servings']}", f"{deltas['fruit_avg_delta']:+.2f}"],
        [
            "Avg Daily Vegetable Servings",
            f"{avg['vegetable_servings']}",
            f"{deltas['vegetable_avg_delta']:+.2f}",
        ],
    ]
    summary_table = Table(summary_rows, colWidths=[65 * mm, 55 * mm, 50 * mm])
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1b4332")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d1d5db")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f9fafb")]),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.extend([summary_table, Spacer(1, 5 * mm)])

    story.append(Paragraph("2. Food-Category Distribution & Trends", h2_style))
    story.append(_category_bar_chart(report["category_distribution"]))
    story.append(Spacer(1, 3 * mm))
    story.append(_weekly_fruit_veg_chart(report["daily_series"]))
    story.append(Spacer(1, 4 * mm))

    story.append(Paragraph("3. Most Frequently Logged Foods", h2_style))
    if report["top_foods"]:
        top_rows = [["Food Item", "Count"]] + [
            [f["name_en"], str(f["count"])] for f in report["top_foods"][:10]
        ]
        top_table = Table(top_rows, colWidths=[120 * mm, 50 * mm])
        top_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2f7d5b")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d1d5db")),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(top_table)
    else:
        story.append(Paragraph("No food items logged for this month.", styles["Normal"]))

    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph("4. Missing Nutritional Information & Data Gaps", h2_style))
    story.append(
        Paragraph(
            f"Days without any meal record: {missing['days_without_records_count']} | "
            f"Missing main meal slots: {missing['missing_main_meals_count']} | "
            f"Items with incomplete nutrition: {missing['items_missing_nutrition']} | "
            f"AI-flagged uncertain items: {missing['uncertain_items_count']}",
            styles["Normal"],
        )
    )

    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph("5. Observations & Areas for Improvement", h2_style))
    for bullet in _build_observations(report):
        story.append(Paragraph(f"• {bullet}", styles["Normal"]))
        story.append(Spacer(1, 1.5 * mm))

    doc.build(story)
    return buf.getvalue()
