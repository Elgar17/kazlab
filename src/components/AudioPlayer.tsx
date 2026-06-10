import { useEffect, useRef, useState } from "react";
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  Music,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { formatTime } from "@/lib/utils";
import type { AppTranslations } from "@/lib/i18n";

export interface AudioPlayerProps {
  src: string | null;
  fileName: string | null;
  durationHint?: number;
  volume: number;
  onVolumeChange: (v: number) => void;
  onDownload?: () => void;
  t: AppTranslations;
}

export function AudioPlayer({ src, fileName, durationHint, volume, onVolumeChange, onDownload, t }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(durationHint ?? 0);
  const hasAudio = Boolean(src);

  useEffect(() => {
    setCurrent(0);
    setPlaying(false);
    if (durationHint !== undefined) setDuration(durationHint);
  }, [src, durationHint]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100;
  }, [volume]);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
    } else {
      void a.play();
    }
  };

  const seek = (v: number) => {
    const a = audioRef.current;
    if (!a || !Number.isFinite(duration)) return;
    a.currentTime = (v / 100) * duration;
  };

  return (
    <div
      className={cn(
        "rounded-xl border bg-white p-4 transition-colors",
        hasAudio
          ? "border-blue-200 bg-blue-50/40 ring-1 ring-blue-500/20"
          : "border-slate-200",
      )}
    >
      <div className="flex items-center gap-4">
        <div
          className={cn(
            "size-14 rounded-lg flex items-center justify-center transition-colors",
            hasAudio ? "bg-blue-100" : "bg-slate-100",
          )}
        >
          <Music className={cn("size-6", hasAudio ? "text-blue-600" : "text-slate-400")} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="truncate">
              <div
                className={cn(
                  "text-sm font-medium truncate",
                  hasAudio ? "text-blue-900" : "text-slate-900",
                )}
              >
                {fileName ?? t.audio.noAudio}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {formatTime(current)} / {formatTime(duration)}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                disabled={!src}
                onClick={onDownload}
                className="h-8"
              >
                <Download className="size-4" />
                {t.audio.download}
              </Button>
              {/* <Button variant="outline" size="icon" className="size-8" disabled={!src}>
                <MoreHorizontal className="size-4" />
              </Button> */}
            </div>
          </div>
          <div className="mt-2">
            <Slider
              min={0}
              max={100}
              step={0.1}
              value={[duration > 0 ? (current / duration) * 100 : 0]}
              onValueChange={([v]) => seek(v)}
              disabled={!src}
            />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between mt-3">
        <div className="w-24" />
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" disabled={!src}>
            <SkipBack className="size-5" />
          </Button>
          <Button
            variant="default"
            size="icon"
            className="rounded-full size-10"
            onClick={togglePlay}
            disabled={!src}
          >
            {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" disabled={!src}>
            <SkipForward className="size-5" />
          </Button>
        </div>
        <div className="w-32 flex items-center gap-2">
          <Volume2 className="size-4 text-slate-500" />
          <Slider
            value={[volume]}
            min={0}
            max={100}
            step={1}
            onValueChange={([v]) => onVolumeChange(v)}
          />
        </div>
      </div>
      {src && (
        <audio
          ref={audioRef}
          src={src}
          onLoadedMetadata={(e) => {
            const d = (e.target as HTMLAudioElement).duration;
            if (Number.isFinite(d)) setDuration(d);
          }}
          onTimeUpdate={(e) => setCurrent((e.target as HTMLAudioElement).currentTime)}
          onEnded={() => setPlaying(false)}
          onPause={() => setPlaying(false)}
          onPlay={() => setPlaying(true)}
          preload="metadata"
        />
      )}
    </div>
  );
}
