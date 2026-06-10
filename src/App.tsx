import { useEffect, useState } from "react";
import { Sidebar, type NavKey } from "@/components/Sidebar";
import { TtsView } from "@/components/TtsView";
import { HistoryView, type HistoryItem } from "@/components/HistoryView";
import { SettingsView } from "@/components/SettingsView";
import { AboutView } from "@/components/AboutView";
import { getModelStatus } from "@/lib/tts";
import {
  DEFAULT_APP_LANGUAGE,
  isAppLanguage,
  translations,
  type AppLanguage,
} from "@/lib/i18n";
import { ModelOnboardingView } from "@/components/ModelOnboardingView";

const APP_LANGUAGE_STORAGE_KEY = "kazlab:app-language";

export default function App() {
  const [nav, setNav] = useState<NavKey>("tts");
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem("kazlab:history");
      return raw ? (JSON.parse(raw) as HistoryItem[]) : [];
    } catch {
      return [];
    }
  });
  const [modelReady, setModelReady] = useState(false);
  const [modelStatusLoading, setModelStatusLoading] = useState(true);
  const [language, setLanguage] = useState<AppLanguage>(() => {
    const stored = localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    return isAppLanguage(stored) ? stored : DEFAULT_APP_LANGUAGE;
  });

  const t = translations[language];

  useEffect(() => {
    void (async () => {
      try {
        const status = await getModelStatus();
        setModelReady(status.status === "ready");
      } catch {
        setModelReady(false);
      } finally {
        setModelStatusLoading(false);
      }
    })();
  }, []);

  const addHistory = (item: HistoryItem) => {
    setHistory((h) => {
      const next = [item, ...h].slice(0, 200);
      try { localStorage.setItem("kazlab:history", JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    try { localStorage.removeItem("kazlab:history"); } catch {}
  };

  const changeLanguage = (nextLanguage: AppLanguage) => {
    setLanguage(nextLanguage);
    localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, nextLanguage);
  };

  if (modelStatusLoading) {
    return (
      <div className="h-screen w-screen bg-slate-50 flex items-center justify-center text-slate-500">
        Loading...
      </div>
    );
  }

  if (!modelReady) {
    return <ModelOnboardingView t={t} onReady={() => setModelReady(true)} />;
  }

  return (
    <div className="h-screen w-screen flex bg-slate-50">
      <Sidebar active={nav} onChange={setNav} t={t} />
      <main className="flex-1 min-w-0 h-full overflow-hidden">
        {nav === "tts" && (
          <TtsView
            t={t}
            history={history}
            onAddHistory={addHistory}
          />
        )}
        {nav === "history" && (
          <HistoryView
            items={history}
            onClear={clearHistory}
            language={language}
            t={t}
          />
        )}
        {nav === "settings" && (
          <SettingsView
            language={language}
            onLanguageChange={changeLanguage}
            t={t}
          />
        )}
        {nav === "about" && <AboutView t={t} />}
      </main>
    </div>
  );
}
