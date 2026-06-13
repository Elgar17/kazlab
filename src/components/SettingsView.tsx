import { useEffect, useState } from "react";
import type { AvailableModelInfo, ModelInfo } from "@/lib/tts";
import {
  getModelInfo,
  getModelStatus,
  listDownloadedModels,
  openModelDirectory,
  setActiveModel,
} from "@/lib/tts";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { APP_LANGUAGES, type AppLanguage, type AppTranslations } from "@/lib/i18n";
import { ModelOnboardingView } from "@/components/ModelOnboardingView";
import { emitModelSwitch } from "@/lib/modelEvents";

export function SettingsView({
  language,
  onLanguageChange,
  t,
}: {
  language: AppLanguage;
  onLanguageChange: (language: AppLanguage) => void;
  t: AppTranslations;
}) {
  return (
    <div className="flex flex-col h-full">
      <header className="px-8 pt-8 pb-4">
        <h1 className="text-2xl font-semibold text-slate-900">{t.settings.title}</h1>
        <p className="text-sm text-slate-500 mt-1">{t.settings.subtitle}</p>
      </header>
      <div className="flex-1 px-8 pb-6 overflow-auto">
        <Tabs defaultValue="general">
          <TabsList className="mb-4">
            <TabsTrigger value="general">{t.settings.tabGeneral}</TabsTrigger>
            <TabsTrigger value="tts">{t.settings.tabTts}</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-3">
            <GeneralTab language={language} onLanguageChange={onLanguageChange} t={t} />
          </TabsContent>

          <TabsContent value="tts" className="space-y-3">
            <TtsTab t={t} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// General tab
// ---------------------------------------------------------------------------

function GeneralTab({
  language,
  onLanguageChange,
  t,
}: {
  language: AppLanguage;
  onLanguageChange: (language: AppLanguage) => void;
  t: AppTranslations;
}) {
  return (
    <Section title={t.settings.languageSection}>
      <KV k={t.settings.appLanguage}>
        <Select
          value={language}
          onValueChange={(value) => onLanguageChange(value as AppLanguage)}
        >
          <SelectTrigger className="h-9 w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APP_LANGUAGES.map((l) => (
              <SelectItem key={l.value} value={l.value}>
                {l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </KV>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// TTS tab
// ---------------------------------------------------------------------------

function TtsTab({ t }: { t: AppTranslations }) {
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [activeModelId, setActiveModelId] = useState<string | null>(null);
  const [downloadedModels, setDownloadedModels] = useState<AvailableModelInfo[]>([]);
  const [switching, setSwitching] = useState(false);

  const refresh = async () => {
    try {
      const [modelInfo, status, models] = await Promise.all([
        getModelInfo().catch(() => null),
        getModelStatus(),
        listDownloadedModels(),
      ]);
      setInfo(modelInfo);
      setActiveModelId(status.active_model_id ?? null);
      setDownloadedModels(models);
    } catch {
      // ignore
    }
  };

  useEffect(() => { void refresh(); }, []);

  const handleSwitch = async (modelId: string) => {
    setSwitching(true);
    try {
      await setActiveModel(modelId);
      await refresh();
      emitModelSwitch();
    } catch (e) {
      console.error(e);
    } finally {
      setSwitching(false);
    }
  };

  const activeModel = downloadedModels.find((m) => m.model_id === activeModelId);
  const activeModelLabel = activeModel?.display_name ?? activeModelId ?? "—";

  return (
    <>
      <Section title={t.settings.activeModel}>
        <KV k={t.settings.activeModel} v={activeModelId ?? "—"} mono />
        <KV k={t.settings.sampleRate} v={info ? `${info.sample_rate} Hz` : "…"} />
        <KV k={t.settings.quality} v={info?.quality ?? "…"} />
        <KV k={t.settings.speakers} v={info ? String(info.num_speakers) : "…"} />
        <KV k={t.settings.modelDirectory} v={info?.model_dir ?? "…"} mono />
        <KV k="">
          <Button size="sm" variant="outline" onClick={() => void openModelDirectory()}>
            {t.settings.openModelDirectory}
          </Button>
        </KV>
        {downloadedModels.length > 0 && (
          <KV k={t.settings.switchModel}>
            <Select
              value={activeModelId ?? ""}
              onValueChange={(id) => {
                if (id !== activeModelId) void handleSwitch(id);
              }}
              disabled={switching}
            >
              <SelectTrigger className="h-9 w-56">
                <SelectValue placeholder={activeModelLabel} />
              </SelectTrigger>
              <SelectContent>
                {downloadedModels.map((m) => (
                  <SelectItem key={m.model_id} value={m.model_id}>
                    {m.display_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </KV>
        )}
      </Section>

      <Section title={t.settings.downloadModels}>
        <ModelOnboardingView
          t={t}
          embedded
          onReady={() => { void refresh(); emitModelSwitch(); }}
        />
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-sm font-semibold text-slate-900 mb-2">{title}</div>
      <div className="divide-y divide-slate-100">{children}</div>
    </div>
  );
}

function KV({
  k,
  v,
  mono,
  children,
}: {
  k: string;
  v?: string;
  mono?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-2 text-sm">
      <span className="text-slate-500">{k}</span>
      {children ?? (
        <span
          className={"text-slate-800 max-w-[60%] truncate " + (mono ? "font-mono text-xs" : "")}
          title={v}
        >
          {v}
        </span>
      )}
    </div>
  );
}
