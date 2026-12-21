def test_login_logout_and_role_guards(client):
    # Unauthenticated request fails
    assert client.get("/api/auth/me").status_code == 401

    # Mother logs in
    res = client.post("/api/auth/login", json={"username": "amma", "password": "mother-pass-123"})
    assert res.status_code == 200
    assert res.json()["role"] == "mother"
    assert "foodtrack_session" in client.cookies

    # Mother cannot access admin endpoints
    assert client.get("/api/auth/users").status_code == 403
    assert client.get("/api/analytics/monthly").status_code == 403
    assert client.get("/api/reports/monthly.pdf").status_code == 403

    # Mother updates language
    lang_res = client.patch("/api/auth/me/language", json={"preferred_lang": "en"})
    assert lang_res.status_code == 200
    assert lang_res.json()["preferred_lang"] == "en"

    # Logout revokes session
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # Admin logs in and accesses admin routes
    admin_res = client.post("/api/auth/login", json={"username": "admin", "password": "admin-pass-123"})
    assert admin_res.status_code == 200
    users_res = client.get("/api/auth/users")
    assert users_res.status_code == 200
    assert len(users_res.json()) == 2


def test_login_rate_limiting(client):
    for _ in range(10):
        r = client.post("/api/auth/login", json={"username": "amma", "password": "wrong-password"})
        assert r.status_code == 401

    blocked = client.post("/api/auth/login", json={"username": "amma", "password": "mother-pass-123"})
    assert blocked.status_code == 429


def test_dev_login_blocked_outside_development_and_allowed_in_development(client, monkeypatch):
    from app.config import get_settings

    # In APP_ENV=test (fixture default), dev quick login must be disabled
    assert client.get("/api/auth/dev-options").json() == {"dev_quick_login": False}
    assert client.post("/api/auth/dev-login", json={"role": "mother"}).status_code == 403

    # In APP_ENV=development, dev quick login succeeds and issues a valid session
    monkeypatch.setenv("APP_ENV", "development")
    get_settings.cache_clear()
    assert client.get("/api/auth/dev-options").json() == {"dev_quick_login": True}
    res = client.post("/api/auth/dev-login", json={"role": "mother"})
    assert res.status_code == 200
    assert res.json()["role"] == "mother"
    assert client.get("/api/auth/me").status_code == 200
