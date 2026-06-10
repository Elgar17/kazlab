import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  getDownloadProgress,
  listAvailableModels,
  listModelSources,
  startModelDownload,
  type AvailableModelInfo,
  type ModelSourceInfo,
} from "@/lib/tts";
import type { AppTranslations } from "@/lib/i18n";

interface Props {
  t: AppTranslations;
  onReady: () => void;
  embedded?: boolean;
}

function formatPercent(value: number): string {
  return `${Math.max(0, Math.min(100, value)).toFixed(1)}%`;
}

function formatSpeed(bytesPerSecond: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return "0 KB/s";
  const kb = bytesPerSecond / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB/s`;
  return `${(kb / 1024).toFixed(2)} MB/s`;
}

function modelStatusLabel(status: AvailableModelInfo["download_status"], t: AppTranslations): string {
  if (status === "downloaded") return t.modelDownload.downloaded;
  if (status === "downloading") return t.modelDownload.downloading;
  if (status === "failed") return t.modelDownload.failed;
  return t.modelDownload.notDownloaded;
}

function ModelDownloadContent({
  t,
  onReady,
  embedded,
}: {
  t: AppTranslations;
  onReady: () => void;
  embedded: boolean;
}) {
  const [sources, setSources] = useState<ModelSourceInfo[]>([]);
  const [sourceId, setSourceId] = useState<string>("");
  const [models, setModels] = useState<AvailableModelInfo[]>([]);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [speedText, setSpeedText] = useState("0 KB/s");
  const [error, setError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const srcs = await listModelSources();
        setSources(srcs);
        const defaultSource = srcs.find((s) => s.is_default) ?? srcs[0];
        if (defaultSource) {
          setSourceId(defaultSource.id);
        }
      } catch (e) {
        setError(String(e));
      }
    })();
  }, []);

  useEffect(() => {
    if (!sourceId) return;
    void refreshModels(sourceId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId]);

  const refreshModels = async (source: string) => {
    const list = await listAvailableModels(source);
    setModels(list);
    if (!selectedModelId && list.length > 0) {
      setSelectedModelId(list[0].model_id);
    }
  };

  useEffect(() => {
    if (!taskId) return;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const progress = await getDownloadProgress(taskId);
          setSpeedText(formatSpeed(progress.speed_bps));
          setModels((prev) =>
            prev.map((m) =>
              m.model_id === progress.model_id
                ? {
                    ...m,
                    download_status:
                      progress.status === "failed"
                        ? "failed"
                        : progress.status === "downloaded"
                          ? "downloaded"
                          : "downloading",
                    downloaded_bytes: progress.downloaded_bytes,
                    total_bytes: progress.total_bytes || m.total_bytes,
                  }
                : m,
            ),
          );
          if (progress.status === "downloaded") {
            window.clearInterval(timer);
            setTaskId(null);
            setError(null);
            await refreshModels(sourceId);
            onReady();
          } else if (progress.status === "failed") {
            window.clearInterval(timer);
            setTaskId(null);
            setError(progress.error ?? t.modelDownload.failed);
            await refreshModels(sourceId);
          }
        } catch (e) {
          setError(String(e));
        }
      })();
    }, 800);
    return () => window.clearInterval(timer);
  }, [onReady, sourceId, t.modelDownload.failed, taskId]);

  const selectedModel = useMemo(
    () => models.find((m) => m.model_id === selectedModelId) ?? null,
    [models, selectedModelId],
  );

  const startDownload = async (modelId: string) => {
    try {
      setError(null);
      const id = await startModelDownload(sourceId, modelId);
      setTaskId(id);
      setModels((prev) =>
        prev.map((m) =>
          m.model_id === modelId
            ? { ...m, download_status: "downloading", downloaded_bytes: 0 }
            : m,
        ),
      );
    } catch (e) {
      setError(String(e));
    }
  };

  const body = (
    <div className="space-y-5">
      {!embedded && (
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t.modelDownload.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.modelDownload.subtitle}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">{t.modelDownload.source}</div>
          <div className="flex gap-2 flex-wrap">
            {sources.map((source) => (
              <Button
                key={source.id}
                variant={source.id === sourceId ? "default" : "outline"}
                size="sm"
                onClick={() => setSourceId(source.id)}
              >
                {source.name}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">{t.modelDownload.model}</div>
          <Button
            variant="outline"
            className="w-full justify-between"
            onClick={() => setDropdownOpen((v) => !v)}
          >
            <span className="truncate">
              {selectedModel?.display_name ?? t.modelDownload.selectModel}
            </span>
            <span className="text-xs text-slate-400">
              {selectedModel ? modelStatusLabel(selectedModel.download_status, t) : ""}
            </span>
          </Button>
          {dropdownOpen && (
            <div className="mt-2 border border-slate-200 rounded-lg bg-white max-h-72 overflow-auto">
              {models.map((model) => {
                const percent =
                  model.total_bytes > 0
                    ? (model.downloaded_bytes / model.total_bytes) * 100
                    : 0;
                const isDownloading = model.download_status === "downloading";
                const needsDownload =
                  model.download_status === "not_downloaded" || model.download_status === "failed";
                return (
                  <div
                    key={model.model_id}
                    className="px-3 py-2 border-b border-slate-100 last:border-b-0"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        className="text-left min-w-0"
                        onClick={() => setSelectedModelId(model.model_id)}
                      >
                        <div className="text-sm font-medium text-slate-800 truncate">
                          {model.display_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {t.modelDownload.size}: {model.size_human}
                        </div>
                        <div className="text-xs text-slate-500">
                          {t.modelDownload.status}: {modelStatusLabel(model.download_status, t)}
                          {isDownloading ? ` (${formatPercent(percent)})` : ""}
                        </div>
                      </button>
                      {needsDownload ? (
                        <Button
                          size="sm"
                          onClick={() => void startDownload(model.model_id)}
                          disabled={!sourceId || taskId !== null}
                        >
                          {model.download_status === "failed"
                            ? t.modelDownload.retry
                            : t.modelDownload.download}
                        </Button>
                      ) : (
                        <span className="text-xs text-emerald-600">
                          {isDownloading ? t.modelDownload.downloading : t.modelDownload.downloaded}
                        </span>
                      )}
                    </div>
                    {isDownloading && (
                      <div className="mt-2 h-1.5 w-full bg-slate-100 rounded">
                        <div
                          className="h-full bg-blue-500 rounded"
                          style={{ width: `${Math.min(percent, 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selectedModel?.download_status === "downloading" && (
        <div className="text-sm text-slate-600">
          {t.modelDownload.progress}:{" "}
          {formatPercent(
            selectedModel.total_bytes > 0
              ? (selectedModel.downloaded_bytes / selectedModel.total_bytes) * 100
              : 0,
          )}{" "}
          · {t.modelDownload.speed}: {speedText}
        </div>
      )}

      {selectedModel?.download_status === "downloaded" && (
        <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-700">
          {t.modelDownload.ready}
        </div>
      )}

      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
    </div>
  );

  return body;
}

export function ModelOnboardingView({ t, onReady, embedded = false }: Props) {
  if (embedded) {
    return <ModelDownloadContent t={t} onReady={onReady} embedded={true} />;
  }

  return (
    <div className="h-screen w-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold text-slate-900">{t.modelDownload.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.modelDownload.subtitle}</p>
        </div>
        <ModelDownloadContent t={t} onReady={onReady} embedded={false} />
      </div>
    </div>
  );
}
