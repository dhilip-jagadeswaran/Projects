import { useEffect, useState } from "react";
import { Download, LogOut } from "lucide-react";
import { api } from "./api/client";
import { AdminDashboard } from "./admin/AdminDashboard";
import { LoginView } from "./components/LoginView";
import { t } from "./i18n/translations";
import { MotherHome } from "./mother/MotherHome";
import type { Lang, User } from "./types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState<Lang>("en");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    api
      .me()
      .then((u) => {
        setUser(u);
        setLang(u.preferred_lang);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function toggleLang() {
    const next: Lang = lang === "en" ? "ta" : "en";
    setLang(next);
    if (user) {
      try {
        const updated = await api.updateLanguage(next);
        setUser(updated);
      } catch {
        // local UI toggle still stays responsive
      }
    }
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  if (loading) {
    return (
      <div className="app-shell">
        <div className="card">Loading FoodTrack AI...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        lang={lang}
        onToggleLang={toggleLang}
        onLoggedIn={(u) => {
          setUser(u);
          setLang(u.preferred_lang);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1 className="topbar-title">{t("appName", lang)}</h1>
          <div className="topbar-sub">
            {user.display_name} ({user.role === "admin" ? "Admin" : "Family"})
          </div>
        </div>
        <div className="topbar-actions">
          {installPrompt && (
            <button type="button" className="btn btn-outline" onClick={handleInstallPwa}>
              <Download size={16} />
              {lang === "ta" ? "நிறுவு" : "Install App"}
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={toggleLang}>
            {lang === "en" ? "தமிழ்" : "English"}
          </button>
          <button type="button" className="btn btn-outline" onClick={handleLogout} title={t("logout", lang)}>
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {user.role === "admin" ? <AdminDashboard lang={lang} /> : <MotherHome lang={lang} />}
    </div>
  );
}

export default App;
