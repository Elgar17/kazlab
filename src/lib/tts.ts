import { invoke } from "@tauri-apps/api/core";
import { convertFileSrc } from "@tauri-apps/api/core";

export interface VoiceInfo {
  id: number;
  key: string;
  display_name: string;
  gender: string;
}

export interface ModelInfo {
  language: {
    code: string;
    family: string;
    region: string;
    name_native: string;
    name_english: string;
    country_english: string;
  };
  sample_rate: number;
  quality: string;
  num_speakers: number;
  binary: string;
  model: string;
  model_dir: string;
}

export interface SynthesisResult {
  wav_path: string;
  sample_rate: number;
  duration_seconds: number;
  elapsed_ms: number;
}

export interface SynthesizeParams {
  text: string;
  speaker_id: number;
  speed: number;
}

export interface ModelSourceInfo {
  id: string;
  name: string;
  is_default: boolean;
}

export interface AvailableModelInfo {
  kind: string;
  model_id: string;
  display_name: string;
  size_bytes: number;
  size_human: string;
  download_status: "not_downloaded" | "downloading" | "downloaded" | "failed";
  downloaded_bytes: number;
  total_bytes: number;
}

export interface ModelStatusInfo {
  status: "missing" | "ready" | "error";
  active_model_id: string | null;
  model_dir: string | null;
  message: string | null;
}

export interface DownloadProgressInfo {
  task_id: string;
  model_id: string;
  status: "downloading" | "downloaded" | "failed";
  downloaded_bytes: number;
  total_bytes: number;
  percent: number;
  speed_bps: number;
  error: string | null;
}

export async function listVoices(): Promise<VoiceInfo[]> {
  return await invoke<VoiceInfo[]>("list_voices");
}

export async function getModelInfo(): Promise<ModelInfo> {
  return await invoke<ModelInfo>("get_model_info");
}

export async function synthesize(params: SynthesizeParams): Promise<SynthesisResult> {
  return await invoke<SynthesisResult>("synthesize", { params });
}

export async function saveAudioAs(srcPath: string, dstPath: string): Promise<void> {
  return await invoke("save_audio_as", { srcPath, dstPath });
}

export function wavToUrl(wavPath: string): string {
  return convertFileSrc(wavPath);
}

export async function getModelStatus(): Promise<ModelStatusInfo> {
  return await invoke<ModelStatusInfo>("get_model_status");
}

export async function listModelSources(): Promise<ModelSourceInfo[]> {
  return await invoke<ModelSourceInfo[]>("list_model_sources");
}

export async function listAvailableModels(sourceId: string): Promise<AvailableModelInfo[]> {
  return await invoke<AvailableModelInfo[]>("list_available_models", { sourceId });
}

export async function startModelDownload(sourceId: string, modelId: string): Promise<string> {
  return await invoke<string>("start_model_download", { sourceId, modelId });
}

export async function getDownloadProgress(taskId: string): Promise<DownloadProgressInfo> {
  return await invoke<DownloadProgressInfo>("get_download_progress", { taskId });
}

export async function openModelDirectory(): Promise<string> {
  return await invoke<string>("open_model_directory");
}

export async function openHistoryDirectory(): Promise<string> {
  return await invoke<string>("open_history_directory");
}

export async function listDownloadedModels(): Promise<AvailableModelInfo[]> {
  return await invoke<AvailableModelInfo[]>("list_downloaded_models");
}

export async function setActiveModel(modelId: string): Promise<void> {
  return await invoke("set_active_model", { modelId });
}
