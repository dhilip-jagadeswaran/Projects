from tests.conftest import make_test_jpeg_bytes


def test_upload_correction_analytics_and_pdf_flow(client):
    # 1. Mother logs in and uploads breakfast photo
    client.post("/api/auth/login", json={"username": "amma", "password": "mother-pass-123"})
    img_bytes = make_test_jpeg_bytes()

    upload_res = client.post(
        "/api/meals/analyze-upload",
        data={
            "meal_category": "breakfast",
            "user_notes": "Morning tiffin",
            "recorded_at": "2026-12-15T08:30:00+05:30",
        },
        files={"photo": ("breakfast.jpg", img_bytes, "image/jpeg")},
    )
    assert upload_res.status_code == 201
    meal = upload_res.json()
    meal_id = meal["id"]
    assert meal["ai_status"] == "analyzed"
    assert len(meal["items"]) == 2
    assert meal["totals"]["protein_g"] == 8.0

    # 2. Private photo endpoint requires auth and returns JPEG when authenticated
    photo_res = client.get(f"/api/meals/{meal_id}/photo")
    assert photo_res.status_code == 200
    assert photo_res.headers["content-type"] == "image/jpeg"

    # 3. Mother corrects items: updates Idli portion and adds Coconut Chutney
    updated_items = [
        {
            "name_en": "Idli",
            "name_ta": "இட்லி",
            "is_mixed_dish": False,
            "observed_components": ["3 steamed cakes"],
            "portion_text": "3 idlis",
            "portion_uncertainty": "low",
            "confidence": 0.95,
            "is_uncertain": False,
            "categories": ["carbohydrate_rich", "protein_rich"],
            "protein_g": 6.8,
            "carbs_g": 36.0,
            "fat_g": 0.9,
            "fibre_g": 1.8,
            "fruit_servings": 0.0,
            "vegetable_servings": 0.0,
        },
        {
            "name_en": "Coconut Chutney",
            "name_ta": "தேங்காய் சட்னி",
            "is_mixed_dish": True,
            "observed_components": ["white coconut paste"],
            "portion_text": "2 tbsp",
            "portion_uncertainty": "medium",
            "confidence": 0.9,
            "is_uncertain": False,
            "categories": ["fat_rich"],
            "protein_g": 1.0,
            "carbs_g": 2.5,
            "fat_g": 5.0,
            "fibre_g": 1.0,
            "fruit_servings": 0.0,
            "vegetable_servings": 0.0,
        },
    ]
    put_res = client.put(
        f"/api/meals/{meal_id}",
        json={"user_notes": "3 idlis with chutney", "items": updated_items},
    )
    assert put_res.status_code == 200
    corrected = put_res.json()
    assert corrected["ai_status"] == "corrected"
    assert corrected["totals"]["protein_g"] == 7.8

    # 4. Daily analytics reflects the corrected totals immediately
    daily_res = client.get("/api/analytics/daily", params={"date": "2026-12-15"})
    assert daily_res.status_code == 200
    daily = daily_res.json()
    assert daily["meals_recorded"] == 1
    assert daily["totals"]["protein_g"] == 7.8
    assert set(daily["missing_main_meals"]) == {"lunch", "dinner"}

    # 5. Admin logs in, inspects weekly/monthly analytics and downloads PDF report
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"username": "admin", "password": "admin-pass-123"})

    weekly_res = client.get("/api/analytics/weekly", params={"end_date": "2026-12-15"})
    assert weekly_res.status_code == 200
    assert weekly_res.json()["total_meals"] == 1

    monthly_res = client.get("/api/analytics/monthly", params={"month": "2026-12"})
    assert monthly_res.status_code == 200
    monthly = monthly_res.json()
    assert monthly["total_meals_recorded"] == 1
    assert monthly["food_variety_count"] == 2
    assert "previous_month_comparison" in monthly

    pdf_res = client.get("/api/reports/monthly.pdf", params={"month": "2026-12"})
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")

    # 6. Deleting the meal removes it from analytics and blocks photo access
    del_res = client.delete(f"/api/meals/{meal_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/meals/{meal_id}/photo").status_code == 404
    daily_after = client.get("/api/analytics/daily", params={"date": "2026-12-15"}).json()
    assert daily_after["meals_recorded"] == 0
