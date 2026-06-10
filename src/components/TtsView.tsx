import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Eraser,
  Upload,
  ChevronDown,
  Gauge,
  User2,
  Volume2 as VolumeIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AudioPlayer } from "./AudioPlayer";
import {
  listVoices,
  getModelInfo,
  synthesize,
  saveAudioAs,
  wavToUrl,
  type VoiceInfo,
  type ModelInfo,
  type SynthesisResult,
} from "@/lib/tts";
import { onModelSwitch } from "@/lib/modelEvents";
import { save } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { open } from "@tauri-apps/plugin-dialog";
import { cn } from "@/lib/utils";
import type { AppTranslations } from "@/lib/i18n";

const SPEED_OPTIONS = [0.6, 0.75, 0.9, 1.0, 1.15, 1.3, 1.5, 1.75, 2.0];
const VOLUME_OPTIONS = [25, 50, 75, 100];

const MAX_CHARS = 5000;

interface HistoryItem {
  id: string;
  text: string;
  voice: string;
  result: SynthesisResult;
  audioUrl: string;
  ts: number;
}

interface Props {
  t: AppTranslations;
  history: HistoryItem[];
  onAddHistory: (item: HistoryItem) => void;
}

export function TtsView({ t, history: _history, onAddHistory }: Props) {
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [text, setText] = useState("");
  const [voiceId, setVoiceId] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1.0);
  const [volume, setVolume] = useState(100);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SynthesisResult | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [model, setModel] = useState<ModelInfo | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const loadVoices = async () => {
    try {
      const [vs, m] = await Promise.all([listVoices(), getModelInfo()]);
      setVoices(vs);
      setModel(m);
      setVoiceId((prev) => {
        if (prev !== null && vs.find((v) => v.id === prev)) return prev;
        const preferred = vs.find((v) => v.display_name === "Aigerim") ?? vs[0];
        return preferred?.id ?? null;
      });
    } catch (e) {
      const msg = String(e);
      setError(msg.includes("MODEL_NOT_READY") ? t.modelDownload.title : msg);
    }
  };

  useEffect(() => {
    void loadVoices();
    return onModelSwitch(() => void loadVoices());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cmd+Enter / Ctrl+Enter to generate
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (!busy && text.trim() && voiceId !== null) {
          void onGenerate();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, text, voiceId]);

  const charCount = text.length;
  const estDuration = useMemo(() => {
    const sec = (charCount * 0.08) / Math.max(speed, 0.1);
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }, [charCount, speed]);

  const onGenerate = async () => {
    if (!text.trim() || voiceId === null) return;
    setBusy(true);
    setError(null);
    try {
      const r = await synthesize({ text, speaker_id: voiceId, speed });
      const url = wavToUrl(r.wav_path) + `?t=${Date.now()}`;
      setResult(r);
      setAudioUrl(url);
      const v = voices.find((x) => x.id === voiceId)!;
      onAddHistory({
        id: crypto.randomUUID(),
        text,
        voice: v.display_name,
        result: r,
        audioUrl: url,
        ts: Date.now(),
      });
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      setError(msg.includes("MODEL_NOT_READY") ? t.modelDownload.title : msg);
    } finally {
      setBusy(false);
    }
  };

  const onImport = async () => {
    try {
      const file = await open({
        multiple: false,
        filters: [{ name: t.tts.textFileFilter, extensions: ["txt", "md"] }],
      });
      if (typeof file === "string") {
        const content = await readTextFile(file);
        setText(content.slice(0, MAX_CHARS));
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const onDownload = async () => {
    if (!result) return;
    const dst = await save({
      defaultPath: `kazlab-${Date.now()}.wav`,
      filters: [{ name: t.tts.wavFileFilter, extensions: ["wav"] }],
    });
    if (dst) {
      await saveAudioAs(result.wav_path, dst);
    }
  };

  const currentVoice = voices.find((v) => v.id === voiceId);
  const fileName = result
    ? `kazlab · ${currentVoice?.display_name ?? t.tts.defaultFileVoice}.wav`
    : null;

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center justify-between px-8 pt-8 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t.tts.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.tts.subtitle}</p>
        </div>
      </header>

      <div className="flex-1 px-8 pb-6 space-y-4 overflow-auto">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-slate-100 text-sm text-slate-700">
              <span>{model?.language?.name_native ?? "Қазақша"} ({t.tts.kazakh})</span>
              <ChevronDown className="size-3.5 opacity-60" />
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setText("")}>
                <Eraser className="size-4" />
                {t.tts.clear}
              </Button>
              <Button variant="outline" size="sm" onClick={onImport}>
                <Upload className="size-4" />
                {t.tts.import}
              </Button>
            </div>
          </div>
          <Textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
            placeholder={t.tts.textPlaceholder}
            className="mt-3 min-h-[160px] text-base"
          />
          <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
            <span>
              {charCount} / {MAX_CHARS} {t.tts.characters}
            </span>
            <span>{estDuration} {t.tts.estimated}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-3 gap-4">
            <ControlSelect
              icon={<User2 className="size-4 text-slate-500" />}
              label={t.tts.voice}
              value={voiceId !== null ? String(voiceId) : ""}
              onChange={(v) => setVoiceId(Number(v))}
              options={voices.map((v) => ({
                value: String(v.id),
                label: v.display_name,
                hint: v.gender,
              }))}
            />
            <ControlSelect
              icon={<Gauge className="size-4 text-slate-500" />}
              label={t.tts.speed}
              value={String(speed)}
              onChange={(v) => setSpeed(Number(v))}
              options={SPEED_OPTIONS.map((v) => ({
                value: String(v),
                label: `${v}x`,
              }))}
            />
            <ControlSelect
              icon={<VolumeIcon className="size-4 text-slate-500" />}
              label={t.tts.volume}
              value={String(volume)}
              onChange={(v) => setVolume(Number(v))}
              options={VOLUME_OPTIONS.map((v) => ({
                value: String(v),
                label: `${v}%`,
              }))}
            />
          </div>
        </div>

        <button
          onClick={onGenerate}
          disabled={busy || !text.trim() || voiceId === null}
          className={cn(
            "w-full rounded-xl border border-slate-200 bg-white py-4 text-sm font-medium text-slate-700 transition-colors",
            "hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed",
            "flex items-center justify-center gap-2",
            !busy && text.trim() && voiceId !== null && "ring-1 ring-blue-500 text-blue-600",
          )}
        >
          <AudioLines className={cn("size-4", busy && "animate-pulse")} />
          {busy ? t.tts.generating : t.tts.generate}
          {!busy && <span className="ml-1 text-xs text-slate-400">⌘↵</span>}
        </button>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <AudioPlayer
          src={audioUrl}
          fileName={fileName}
          durationHint={result?.duration_seconds}
          volume={volume}
          onVolumeChange={setVolume}
          onDownload={onDownload}
          t={t}
        />
      </div>
    </div>
  );
}

function ControlSelect({
  icon,
  label,
  value,
  onChange,
  options,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; hint?: string }[];
}) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-500 mb-1.5">{label}</div>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-10">
          <div className="flex items-center gap-2 text-sm text-slate-700">
            {icon}
            <SelectValue placeholder="—" />
          </div>
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              <span className="font-medium">{opt.label}</span>
              {opt.hint && (
                <span className="ml-2 text-xs text-slate-400">{opt.hint}</span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
