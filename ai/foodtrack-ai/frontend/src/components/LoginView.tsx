import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { t } from "../i18n/translations";
import type { Lang, User } from "../types";

interface LoginViewProps {
  lang: Lang;
  onToggleLang: () => void;
  onLoggedIn: (user: User) => void;
}

export function LoginView({ lang, onToggleLang, onLoggedIn }: LoginViewProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [devQuickLogin, setDevQuickLogin] = useState(false);
  const [inviteRequired, setInviteRequired] = useState(false);

  useEffect(() => {
    api
      .devOptions()
      .then((res) => {
        setDevQuickLogin(res.dev_quick_login);
        setInviteRequired(Boolean(res.invite_required));
      })
      .catch(() => {
        setDevQuickLogin(false);
        setInviteRequired(false);
      });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === "signup"
          ? await api.signup({
              username: username.trim(),
              display_name: displayName.trim(),
              preferred_lang: lang,
              password,
              invite_code: inviteCode.trim(),
            })
          : await api.login(username.trim(), password);
      onLoggedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleDevLogin(role: "mother" | "admin") {
    setError(null);
    setLoading(true);
    try {
      const user = await api.devLogin(role);
      onLoggedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dev login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell" style={{ maxWidth: 440, paddingTop: 32 }}>
      <div className="topbar">
        <div>
          <h1 className="topbar-title">{t("appName", lang)}</h1>
        </div>
        <button type="button" className="btn btn-outline" onClick={onToggleLang}>
          {lang === "en" ? "தமிழ்" : "English"}
        </button>
      </div>

      <form className="card" onSubmit={handleSubmit}>
        <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>
          {mode === "signup" ? t("signupTitle", lang) : t("loginTitle", lang)}
        </h2>
        {error && <div className="error-box">{error}</div>}

        {mode === "signup" && (
          <div style={{ marginBottom: 12 }}>
            <label className="label" htmlFor="display_name">
              {t("displayName", lang)}
            </label>
            <input
              id="display_name"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={lang === "ta" ? "எ.கா: அம்மா / அப்பா" : "e.g. Amma / Appa / Priya"}
              required
            />
          </div>
        )}

        <div style={{ marginBottom: 12 }}>
          <label className="label" htmlFor="username">
            {t("username", lang)}
          </label>
          <input
            id="username"
            className="input"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label className="label" htmlFor="password">
            {t("password", lang)}
          </label>
          <input
            id="password"
            type="password"
            className="input"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 6 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {mode === "signup" && inviteRequired && (
          <div style={{ marginBottom: 16 }}>
            <label className="label" htmlFor="invite_code">
              {t("inviteCode", lang)}
            </label>
            <input
              id="invite_code"
              className="input"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              required
            />
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
          {loading
            ? "..."
            : mode === "signup"
              ? t("signUpAndEnter", lang)
              : t("signIn", lang)}
        </button>

        <button
          type="button"
          className="btn btn-secondary btn-full"
          style={{ marginTop: 10 }}
          onClick={() => {
            setMode((prev) => (prev === "login" ? "signup" : "login"));
            setError(null);
          }}
        >
          {mode === "login" ? t("createAccountTab", lang) : t("backToLoginTab", lang)}
        </button>

        {devQuickLogin && (
          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: "1px dashed var(--border)",
            }}
          >
            <div className="label" style={{ marginBottom: 8 }}>
              {lang === "ta"
                ? "டெவ் விரைவு நுழைவு (உள்ளூர் சோதனைக்கு மட்டும்)"
                : "Dev Quick Access (local development only)"}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loading}
                onClick={() => handleDevLogin("mother")}
              >
                {lang === "ta" ? "அம்மா (Mother)" : "Amma (Mother)"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loading}
                onClick={() => handleDevLogin("admin")}
              >
                {lang === "ta" ? "நிர்வாகி (Admin)" : "Admin"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
