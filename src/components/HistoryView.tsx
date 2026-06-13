import { useRef, useState } from "react";
import { Clock3, Copy, Check, Play, Pause, Download, Trash2, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveAudioAs, openHistoryDirectory } from "@/lib/tts";
import { save } from "@tauri-apps/plugin-dialog";
import type { SynthesisResult } from "@/lib/tts";
import type { AppLanguage, AppTranslations } from "@/lib/i18n";

export interface HistoryItem {
  id: string;
  text: string;
  voice: string;
  result: SynthesisResult;
  audioUrl: string;
  ts: number;
}

function HistoryCard({ item, t }: { item: HistoryItem; t: AppTranslations }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
    } else {
      void a.play();
    }
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const onDownload = async () => {
    try {
      const dst = await save({
        defaultPath: `kazlab-${item.id}.wav`,
        filters: [{ name: "WAV", extensions: ["wav"] }],
      });
      if (dst) await saveAudioAs(item.result.wav_path, dst);
    } catch {}
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
            <span>{new Date(item.ts).toLocaleString()}</span>
            <span>·</span>
            <span className="font-medium text-slate-500">{item.voice}</span>
            <span>·</span>
            <span>{item.result.duration_seconds.toFixed(1)}s</span>
          </div>
          <p className="text-sm text-slate-800 mt-1.5 line-clamp-3 leading-relaxed">
            {item.text}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            title={copied ? t.history.copied : t.history.copy}
            onClick={onCopy}
          >
            {copied ? (
              <Check className="size-3.5 text-green-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="size-8"
            title={playing ? t.history.pause : t.history.play}
            onClick={togglePlay}
          >
            {playing ? (
              <Pause className="size-3.5" />
            ) : (
              <Play className="size-3.5" />
            )}
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="size-8"
            title={t.history.download}
            onClick={onDownload}
          >
            <Download className="size-3.5" />
          </Button>
        </div>
      </div>

      <audio
        ref={audioRef}
        src={item.audioUrl}
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        preload="none"
      />
    </div>
  );
}

export function HistoryView({
  items,
  onClear,
  language: _language,
  t,
}: {
  items: HistoryItem[];
  onClear: () => void;
  language: AppLanguage;
  t: AppTranslations;
}) {
  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center justify-between px-8 pt-8 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t.history.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.history.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void openHistoryDirectory()}>
            <FolderOpen className="size-4" /> {t.history.openDirectory}
          </Button>
          <Button variant="outline" size="sm" onClick={onClear} disabled={items.length === 0}>
            <Trash2 className="size-4" /> {t.history.clear}
          </Button>
        </div>
      </header>

      <div className="flex-1 px-8 pb-6 space-y-3 overflow-auto">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
            <Clock3 className="size-8 mx-auto mb-3 text-slate-300" />
            {t.history.empty}
          </div>
        ) : (
          items.map((it) => <HistoryCard key={it.id} item={it} t={t} />)
        )}
      </div>
    </div>
  );
}
