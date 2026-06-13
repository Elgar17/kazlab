use anyhow::{anyhow, Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

use crate::model_manager;

#[derive(Clone, Debug, Default)]
pub struct TtsConfig {
    pub binary: PathBuf,
    pub model: PathBuf,
    pub tokens: PathBuf,
    pub data_dir: PathBuf,
    pub model_json: ModelJson,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ModelJson {
    #[serde(default)]
    pub audio: AudioMeta,
    #[serde(default)]
    pub language: LanguageMeta,
    #[serde(default)]
    pub num_speakers: i32,
    #[serde(default)]
    pub speaker_id_map: BTreeMap<String, i32>,
    #[serde(default)]
    pub dataset: String,
    #[serde(default)]
    pub piper_version: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct AudioMeta {
    #[serde(default)]
    pub sample_rate: i32,
    #[serde(default)]
    pub quality: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct LanguageMeta {
    #[serde(default)]
    pub code: String,
    #[serde(default)]
    pub family: String,
    #[serde(default)]
    pub region: String,
    #[serde(default)]
    pub name_native: String,
    #[serde(default)]
    pub name_english: String,
    #[serde(default)]
    pub country_english: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct VoiceInfo {
    pub id: i32,
    pub key: String,
    pub display_name: String,
    pub gender: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct ModelInfo {
    pub language: LanguageMeta,
    pub sample_rate: i32,
    pub quality: String,
    pub num_speakers: i32,
    pub binary: String,
    pub model: String,
    pub model_dir: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct SynthesisResult {
    pub wav_path: String,
    pub sample_rate: i32,
    pub duration_seconds: f32,
    pub elapsed_ms: u64,
}

impl TtsConfig {
    /// 探测项目自带的 sherpa-onnx 二进制和 ISSAI 模型路径
    ///
    /// - release 模式：从 Tauri resource_dir 加载（已 bundle 到 .app/Contents/Resources/）
    /// - dev 模式：从 workspace 的 binaries/ 目录加载
    pub fn detect(app: &AppHandle) -> Result<Self> {
        let base = detect_binary_base(app)?;
        let binary = base.join("binaries/sherpa-onnx/bin/sherpa-onnx-offline-tts");
        let model_dir = model_manager::resolve_active_model_dir(app, model_manager::ModelKind::Tts)?;
        let model = detect_model_file(&model_dir)?;
        let tokens = model_dir.join("tokens.txt");
        let data_dir = detect_data_dir(&base, &model_dir)?;

        if !binary.exists() {
            return Err(anyhow!(
                "sherpa-onnx binary not found at {}",
                binary.display()
            ));
        }
        if !model.exists() {
            return Err(anyhow!("model not found at {}", model.display()));
        }

        let json_path = model.with_extension("onnx.json");
        let model_json: ModelJson = if json_path.exists() {
            let raw = std::fs::read_to_string(&json_path)
                .with_context(|| format!("read {}", json_path.display()))?;
            serde_json::from_str(&raw)?
        } else {
            ModelJson::default()
        };

        Ok(Self {
            binary,
            model,
            tokens,
            data_dir,
            model_json,
        })
    }

    pub fn model_info(&self) -> ModelInfo {
        ModelInfo {
            language: self.model_json.language.clone(),
            sample_rate: self.model_json.audio.sample_rate,
            quality: self.model_json.audio.quality.clone(),
            num_speakers: self.model_json.num_speakers,
            binary: self.binary.display().to_string(),
            model: self.model.display().to_string(),
            model_dir: self
                .model
                .parent()
                .map(|p| p.display().to_string())
                .unwrap_or_default(),
        }
    }

    pub fn voices(&self) -> Vec<VoiceInfo> {
        // 单说话人模型：speaker_id_map 为空，但模型可用，用 dataset 名作为唯一声音
        if self.model_json.speaker_id_map.is_empty() {
            let key = if !self.model_json.dataset.is_empty() {
                self.model_json.dataset.clone()
            } else {
                "default".to_string()
            };
            return vec![VoiceInfo {
                id: 0,
                display_name: capitalize(&key),
                gender: gender_from(&key),
                key,
            }];
        }

        // 用 piper 模型自带的 speaker_id_map 生成更可读的展示
        let mut list: Vec<(i32, String)> = self
            .model_json
            .speaker_id_map
            .iter()
            .map(|(k, v)| (*v, k.clone()))
            .collect();
        list.sort_by_key(|(id, _)| *id);

        list.into_iter()
            .map(|(id, key)| VoiceInfo {
                id,
                display_name: pretty_name(&key),
                gender: gender_from(&key),
                key,
            })
            .collect()
    }

    pub fn synthesize(&self, params: &super::SynthesizeParams) -> Result<SynthesisResult> {
        let text = params.text.trim();
        if text.is_empty() {
            return Err(anyhow!("text is empty"));
        }
        let speed = clamp(params.speed, 0.3, 3.0);

        // 把 speaker_id 钳制到当前模型的合法范围。切换到说话人更少的模型后，
        // 前端可能仍持有旧的 speaker_id；越界的 --sid 会让 sherpa-onnx 崩溃
        // （表现为 "exited with code None"，即被信号杀死）。
        let max_sid = (self.model_json.num_speakers - 1).max(0);
        let sid = params.speaker_id.clamp(0, max_sid);

        let out_path = generated_audio_path()?;
        let started = std::time::Instant::now();

        let output = Command::new(&self.binary)
            .arg(format!("--vits-model={}", self.model.display()))
            .arg(format!("--vits-tokens={}", self.tokens.display()))
            .arg(format!("--vits-data-dir={}", self.data_dir.display()))
            .arg(format!("--sid={sid}"))
            .arg(format!("--speed={speed}"))
            .arg(format!("--output-filename={}", out_path.display()))
            .arg(text)
            .output()
            .with_context(|| format!("spawn {}", self.binary.display()))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(anyhow!(
                "sherpa-onnx exited with code {:?}: {}",
                output.status.code(),
                stderr.trim()
            ));
        }

        let elapsed_ms = started.elapsed().as_millis() as u64;
        let sample_rate = self.model_json.audio.sample_rate.max(22050);
        let duration_seconds = wav_duration(&out_path).unwrap_or(0.0);

        Ok(SynthesisResult {
            wav_path: out_path.display().to_string(),
            sample_rate,
            duration_seconds,
            elapsed_ms,
        })
    }
}

fn capitalize(s: &str) -> String {
    let mut c = s.chars();
    match c.next() {
        None => String::new(),
        Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
    }
}

fn gender_from(key: &str) -> String {
    if key.contains("_F") || key.contains("Raya") {
        "Female".into()
    } else if key.contains("_M") || key.contains("Iseke") {
        "Male".into()
    } else {
        "Unknown".into()
    }
}

fn pretty_name(key: &str) -> String {
    // ISSAI_KazakhTTS2_M2 -> Magzhan
    match key {
        "ISSAI_KazakhTTS_M1_Iseke" => "Iseke".into(),
        "ISSAI_KazakhTTS2_M2" => "Magzhan".into(),
        "ISSAI_KazakhTTS_F1_Raya" => "Raya".into(),
        "ISSAI_KazakhTTS2_F1" => "Aigerim".into(),
        "ISSAI_KazakhTTS2_F2" => "Aizhan".into(),
        "ISSAI_KazakhTTS2_F3" => "Aida".into(),
        _ => key.replace("ISSAI_KazakhTTS_", "").replace("ISSAI_KazakhTTS2_", ""),
    }
}

fn clamp(v: f32, lo: f32, hi: f32) -> f32 {
    v.max(lo).min(hi)
}

fn detect_binary_base(app: &AppHandle) -> Result<PathBuf> {
    if !cfg!(debug_assertions) {
        return app
            .path()
            .resource_dir()
            .map_err(|e| anyhow!("resource_dir: {e}"));
    }

    let cwd = std::env::current_dir().context("current_dir")?;
    let candidates = vec![cwd.clone(), cwd.join(".."), cwd.join("../..")];
    for dir in candidates {
        if dir.join("binaries/sherpa-onnx/bin/sherpa-onnx-offline-tts").exists() {
            return Ok(dir);
        }
    }
    Err(anyhow!("failed to detect binaries directory in dev mode"))
}

fn detect_model_file(model_dir: &Path) -> Result<PathBuf> {
    let mut onnx_files = Vec::new();
    for entry in std::fs::read_dir(model_dir)? {
        let entry = entry?;
        let p = entry.path();
        if p.extension().and_then(|s| s.to_str()) == Some("onnx") {
            onnx_files.push(p);
        }
    }
    onnx_files
        .into_iter()
        .next()
        .ok_or_else(|| anyhow!("model not found at {}", model_dir.display()))
}

fn detect_data_dir(base: &Path, model_dir: &Path) -> Result<PathBuf> {
    let direct = model_dir.join("espeak-ng-data");
    if direct.exists() {
        return Ok(direct);
    }
    let bundled = base.join("binaries/espeak-ng-data");
    if bundled.exists() {
        return Ok(bundled);
    }
    let legacy = base.join("binaries/models/vits-piper-kk_KZ-issai-high/espeak-ng-data");
    if legacy.exists() {
        return Ok(legacy);
    }
    Err(anyhow!("espeak-ng-data not found"))
}

fn generated_audio_path() -> Result<PathBuf> {
    let base = audio_cache_dir().context("locate cache dir")?;
    std::fs::create_dir_all(&base)?;
    evict_old_audio(&base);
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S-%3f");
    Ok(base.join(format!("kazlab-{stamp}.wav")))
}

/// 打开历史音频保存目录（~/.kazlab/cache/tts），返回其路径
pub fn open_audio_directory() -> Result<String> {
    let dir = audio_cache_dir().context("locate cache dir")?;
    std::fs::create_dir_all(&dir)?;
    Command::new("open")
        .arg(&dir)
        .status()
        .with_context(|| format!("open {}", dir.display()))?;
    Ok(dir.display().to_string())
}

fn audio_cache_dir() -> Option<PathBuf> {
    std::env::var("HOME")
        .ok()
        .map(|h| PathBuf::from(h).join(".kazlab/cache/tts"))
}

fn evict_old_audio(dir: &Path) {
    const MAX_FILES: usize = 50;
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = entries
        .flatten()
        .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("wav"))
        .filter_map(|e| e.metadata().ok()?.modified().ok().map(|t| (t, e.path())))
        .collect();
    if files.len() <= MAX_FILES { return }
    files.sort_by_key(|(t, _)| *t);
    for (_, path) in &files[..files.len() - MAX_FILES] {
        let _ = std::fs::remove_file(path);
    }
}

/// 仅读 WAV 头计算时长（PCM 16-bit）
fn wav_duration(p: &Path) -> Result<f32> {
    let bytes = std::fs::read(p)?;
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Ok(0.0);
    }
    let byte_rate = u32::from_le_bytes(bytes[28..32].try_into().unwrap()) as f32;
    let mut i = 12usize;
    while i + 8 <= bytes.len() {
        let id = &bytes[i..i + 4];
        let size = u32::from_le_bytes(bytes[i + 4..i + 8].try_into().unwrap()) as usize;
        if id == b"data" {
            return Ok((size as f32) / byte_rate.max(1.0));
        }
        i += 8 + size;
    }
    Ok(0.0)
}
