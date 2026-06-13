use anyhow::{anyhow, Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use tauri::AppHandle;
use tokio::io::AsyncWriteExt;

// ---------------------------------------------------------------------------
// Model kind
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModelKind {
    Tts,
    // Asr,
    // Llm,
}

impl ModelKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            ModelKind::Tts => "tts",
        }
    }
}

// ---------------------------------------------------------------------------
// Internal specs
// ---------------------------------------------------------------------------

#[derive(Clone)]
struct ModelSpec {
    model_id: &'static str,
    display_name: &'static str,
    source_repo: &'static str,
    file_stem: &'static str,
    size_bytes: u64,
    kind: ModelKind,
}

#[derive(Clone)]
struct SourceSpec {
    id: &'static str,
    name: &'static str,
    host_prefix: &'static str,
    is_default: bool,
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

#[derive(Clone, Serialize)]
pub struct ModelSourceInfo {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[derive(Clone, Serialize)]
pub struct AvailableModelInfo {
    pub kind: String,
    pub model_id: String,
    pub display_name: String,
    pub size_bytes: u64,
    pub size_human: String,
    pub download_status: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Clone, Serialize)]
pub struct ModelStatusInfo {
    pub status: String,
    pub active_model_id: Option<String>,
    pub model_dir: Option<String>,
    pub message: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct DownloadProgressInfo {
    pub task_id: String,
    pub model_id: String,
    pub status: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: f32,
    pub speed_bps: f64,
    pub error: Option<String>,
}

// ---------------------------------------------------------------------------
// Active model storage — keyed by ModelKind string
//
// File format (active-model.json):
//   { "tts": { "active_model_id": "...", "model_dir": "...", ... } }
//
// Migration: old flat format { "active_model_id": "...", ... } is detected
// and silently promoted to the keyed format on first read.
// ---------------------------------------------------------------------------

#[derive(Clone, Serialize, Deserialize)]
struct ActiveModelRecord {
    active_model_id: String,
    source_id: String,
    model_dir: String,
    installed_at: String,
}

type ActiveModelStore = HashMap<String, ActiveModelRecord>;

fn read_active_model_store(app: &AppHandle) -> Result<ActiveModelStore> {
    let path = active_model_record_path(app)?;
    if !path.exists() {
        return Ok(HashMap::new());
    }
    let raw = std::fs::read_to_string(&path)
        .with_context(|| format!("read {}", path.display()))?;

    // Current keyed format: {"tts": { record }}
    if let Ok(store) = serde_json::from_str::<ActiveModelStore>(&raw) {
        return Ok(store);
    }
    // Migrate legacy flat format: {"active_model_id": "...", ...}
    if let Ok(old) = serde_json::from_str::<ActiveModelRecord>(&raw) {
        let store = HashMap::from([(ModelKind::Tts.as_str().to_string(), old)]);
        let _ = write_active_model_store(app, &store);
        return Ok(store);
    }
    Ok(HashMap::new())
}

fn write_active_model_store(app: &AppHandle, store: &ActiveModelStore) -> Result<()> {
    let path = active_model_record_path(app)?;
    let raw = serde_json::to_string_pretty(store)?;
    std::fs::write(&path, raw).with_context(|| format!("write {}", path.display()))?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Download task registry
// ---------------------------------------------------------------------------

#[derive(Clone)]
struct DownloadTask {
    task_id: String,
    model_id: String,
    status: String,
    downloaded_bytes: u64,
    total_bytes: u64,
    speed_bps: f64,
    error: Option<String>,
}

fn tasks() -> &'static Mutex<HashMap<String, DownloadTask>> {
    static TASKS: OnceLock<Mutex<HashMap<String, DownloadTask>>> = OnceLock::new();
    TASKS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn current_task_for_model(model_id: &str) -> Option<DownloadTask> {
    tasks()
        .lock()
        .unwrap()
        .values()
        .find(|t| t.model_id == model_id && t.status == "downloading")
        .cloned()
}

fn update_task(task_id: &str, updater: impl FnOnce(&mut DownloadTask)) {
    if let Some(task) = tasks().lock().unwrap().get_mut(task_id) {
        updater(task);
    }
}

fn put_task(task: DownloadTask) {
    tasks().lock().unwrap().insert(task.task_id.clone(), task);
}

// ---------------------------------------------------------------------------
// Model & source registries
// ---------------------------------------------------------------------------

fn all_models() -> Vec<ModelSpec> {
    vec![
        ModelSpec {
            model_id: "vits-piper-kk_KZ-iseke-x_low",
            display_name: "kk_KZ iseke x_low",
            source_repo: "vits-piper-kk_KZ-iseke-x_low",
            file_stem: "kk_KZ-iseke-x_low",
            size_bytes: 28_130_918,
            kind: ModelKind::Tts,
        },
        ModelSpec {
            model_id: "vits-piper-kk_KZ-raya-x_low",
            display_name: "kk_KZ raya x_low",
            source_repo: "vits-piper-kk_KZ-raya-x_low",
            file_stem: "kk_KZ-raya-x_low",
            size_bytes: 28_130_918,
            kind: ModelKind::Tts,
        },
        ModelSpec {
            model_id: "vits-piper-kk_KZ-issai-high",
            display_name: "kk_KZ issai high",
            source_repo: "vits-piper-kk_KZ-issai-high",
            file_stem: "kk_KZ-issai-high",
            size_bytes: 127_864_385,
            kind: ModelKind::Tts,
        },
    ]
}

fn all_sources() -> Vec<SourceSpec> {
    vec![
        SourceSpec {
            id: "huggingface",
            name: "Hugging Face",
            host_prefix: "https://huggingface.co/csukuangfj",
            is_default: true,
        },
        SourceSpec {
            id: "china_mirror",
            name: "China Mirror",
            host_prefix: "https://hf-mirror.com/csukuangfj",
            is_default: false,
        },
    ]
}

fn source_by_id(source_id: &str) -> Result<SourceSpec> {
    all_sources()
        .into_iter()
        .find(|s| s.id == source_id)
        .ok_or_else(|| anyhow!("unknown source id: {source_id}"))
}

fn model_by_id(model_id: &str) -> Result<ModelSpec> {
    all_models()
        .into_iter()
        .find(|m| m.model_id == model_id)
        .ok_or_else(|| anyhow!("unknown model id: {model_id}"))
}

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

fn kazlab_home() -> Result<PathBuf> {
    let home = std::env::var("HOME").context("HOME not set")?;
    let dir = PathBuf::from(home).join(".kazlab");
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn models_root(_app: &AppHandle) -> Result<PathBuf> {
    let root = kazlab_home()?.join("models").join("tts");
    std::fs::create_dir_all(&root)?;
    Ok(root)
}

fn active_model_record_path(app: &AppHandle) -> Result<PathBuf> {
    Ok(models_root(app)?.join("active-model.json"))
}

fn model_dir(app: &AppHandle, model_id: &str) -> Result<PathBuf> {
    Ok(models_root(app)?.join(model_id))
}

fn required_files(model: &ModelSpec) -> Vec<String> {
    vec![
        format!("{}.onnx", model.file_stem),
        format!("{}.onnx.json", model.file_stem),
        "tokens.txt".to_string(),
    ]
}

fn is_model_downloaded(app: &AppHandle, model: &ModelSpec) -> Result<bool> {
    let dir = model_dir(app, model.model_id)?;
    if !dir.exists() {
        return Ok(false);
    }
    for rel in required_files(model) {
        if !dir.join(rel).exists() {
            return Ok(false);
        }
    }
    Ok(true)
}

fn format_size(mut bytes: u64) -> String {
    let units = ["B", "KB", "MB", "GB"];
    let mut idx = 0usize;
    let mut rem = 0u64;
    while bytes >= 1024 && idx < units.len() - 1 {
        rem = bytes % 1024;
        bytes /= 1024;
        idx += 1;
    }
    if idx == 0 {
        format!("{bytes} {}", units[idx])
    } else {
        let decimal = ((rem as f64 / 1024.0) * 10.0).round() as i32;
        format!("{bytes}.{} {}", decimal.clamp(0, 9), units[idx])
    }
}

fn model_file_urls(source: &SourceSpec, model: &ModelSpec) -> Vec<(String, String)> {
    required_files(model)
        .into_iter()
        .map(|rel| {
            let url = format!(
                "{}/{}/resolve/main/{}",
                source.host_prefix, model.source_repo, rel
            );
            (url, rel)
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

pub fn list_model_sources() -> Vec<ModelSourceInfo> {
    all_sources()
        .into_iter()
        .map(|s| ModelSourceInfo {
            id: s.id.to_string(),
            name: s.name.to_string(),
            is_default: s.is_default,
        })
        .collect()
}

pub fn get_model_status(app: &AppHandle, kind: ModelKind) -> Result<ModelStatusInfo> {
    let store = read_active_model_store(app)?;
    let Some(record) = store.get(kind.as_str()) else {
        return Ok(ModelStatusInfo {
            status: "missing".to_string(),
            active_model_id: None,
            model_dir: None,
            message: None,
        });
    };

    let model = model_by_id(&record.active_model_id)?;
    if is_model_downloaded(app, &model)? {
        return Ok(ModelStatusInfo {
            status: "ready".to_string(),
            active_model_id: Some(record.active_model_id.clone()),
            model_dir: Some(record.model_dir.clone()),
            message: None,
        });
    }

    Ok(ModelStatusInfo {
        status: "missing".to_string(),
        active_model_id: None,
        model_dir: None,
        message: Some("active model files are missing".to_string()),
    })
}

pub fn resolve_active_model_dir(app: &AppHandle, kind: ModelKind) -> Result<PathBuf> {
    let status = get_model_status(app, kind)?;
    if status.status != "ready" {
        return Err(anyhow!("MODEL_NOT_READY"));
    }
    Ok(PathBuf::from(
        status.model_dir.ok_or_else(|| anyhow!("MODEL_NOT_READY"))?,
    ))
}

pub fn list_available_models(app: &AppHandle, _source_id: &str) -> Result<Vec<AvailableModelInfo>> {
    let mut out = Vec::new();
    for model in all_models() {
        let downloaded = is_model_downloaded(app, &model)?;
        let task = current_task_for_model(model.model_id);
        let (download_status, downloaded_bytes, total_bytes) = if let Some(t) = task {
            ("downloading".to_string(), t.downloaded_bytes, t.total_bytes)
        } else if downloaded {
            ("downloaded".to_string(), model.size_bytes, model.size_bytes)
        } else {
            ("not_downloaded".to_string(), 0, model.size_bytes)
        };
        out.push(AvailableModelInfo {
            kind: model.kind.as_str().to_string(),
            model_id: model.model_id.to_string(),
            display_name: model.display_name.to_string(),
            size_bytes: model.size_bytes,
            size_human: format_size(model.size_bytes),
            download_status,
            downloaded_bytes,
            total_bytes,
        });
    }
    Ok(out)
}

pub fn set_active_model(app: &AppHandle, model_id: &str) -> Result<()> {
    let model = model_by_id(model_id)?;
    if !is_model_downloaded(app, &model)? {
        return Err(anyhow!("model not downloaded: {model_id}"));
    }
    let dir = model_dir(app, model_id)?;
    let mut store = read_active_model_store(app)?;
    store.insert(
        model.kind.as_str().to_string(),
        ActiveModelRecord {
            active_model_id: model_id.to_string(),
            source_id: String::new(),
            model_dir: dir.display().to_string(),
            installed_at: chrono::Local::now().to_rfc3339(),
        },
    );
    write_active_model_store(app, &store)
}

pub fn list_downloaded_models(app: &AppHandle) -> Result<Vec<AvailableModelInfo>> {
    let mut out = Vec::new();
    for model in all_models() {
        if is_model_downloaded(app, &model)? {
            out.push(AvailableModelInfo {
                kind: model.kind.as_str().to_string(),
                model_id: model.model_id.to_string(),
                display_name: model.display_name.to_string(),
                size_bytes: model.size_bytes,
                size_human: format_size(model.size_bytes),
                download_status: "downloaded".to_string(),
                downloaded_bytes: model.size_bytes,
                total_bytes: model.size_bytes,
            });
        }
    }
    Ok(out)
}

pub fn start_model_download(app: AppHandle, source_id: String, model_id: String) -> Result<String> {
    let source = source_by_id(&source_id)?;
    let model = model_by_id(&model_id)?;
    if is_model_downloaded(&app, &model)? {
        return Err(anyhow!("model already downloaded"));
    }
    if current_task_for_model(model.model_id).is_some() {
        return Err(anyhow!("model is downloading"));
    }

    let task_id = format!(
        "{}-{}",
        model.model_id,
        chrono::Local::now().format("%Y%m%d%H%M%S%3f")
    );
    put_task(DownloadTask {
        task_id: task_id.clone(),
        model_id: model.model_id.to_string(),
        status: "downloading".to_string(),
        downloaded_bytes: 0,
        total_bytes: 0,
        speed_bps: 0.0,
        error: None,
    });

    let task_id_for_worker = task_id.clone();
    tauri::async_runtime::spawn(async move {
        let result: Result<()> = async {
            let root = models_root(&app)?;
            let tmp_dir = root.join(".tmp").join(&task_id_for_worker);
            let final_dir = root.join(model.model_id);
            if tmp_dir.exists() {
                std::fs::remove_dir_all(&tmp_dir)?;
            }
            tokio::fs::create_dir_all(&tmp_dir).await?;
            let client = reqwest::Client::new();

            for (url, rel_path) in model_file_urls(&source, &model) {
                let target = tmp_dir.join(rel_path);
                stream_download_file(&client, &url, &target, &task_id_for_worker).await?;
            }

            if final_dir.exists() {
                std::fs::remove_dir_all(&final_dir)?;
            }
            std::fs::rename(&tmp_dir, &final_dir)?;

            // 仅在该类型还没有 active 模型时(首次下载)才自动激活。
            // 后续下载的模型不抢占用户已选中的 active 模型,
            // 否则同时下载多个模型时,后下完的会覆盖当前选择。
            let mut store = read_active_model_store(&app)?;
            if !store.contains_key(model.kind.as_str()) {
                store.insert(
                    model.kind.as_str().to_string(),
                    ActiveModelRecord {
                        active_model_id: model.model_id.to_string(),
                        source_id: source.id.to_string(),
                        model_dir: final_dir.display().to_string(),
                        installed_at: chrono::Local::now().to_rfc3339(),
                    },
                );
                write_active_model_store(&app, &store)?;
            }
            Ok(())
        }
        .await;

        match result {
            Ok(()) => update_task(&task_id_for_worker, |task| {
                task.status = "downloaded".to_string();
                if task.total_bytes == 0 {
                    task.total_bytes = model.size_bytes;
                }
            }),
            Err(e) => update_task(&task_id_for_worker, |task| {
                task.status = "failed".to_string();
                task.error = Some(e.to_string());
            }),
        }
    });

    Ok(task_id)
}

pub fn get_download_progress(task_id: &str) -> Result<DownloadProgressInfo> {
    let locked = tasks().lock().unwrap();
    let task = locked
        .get(task_id)
        .cloned()
        .ok_or_else(|| anyhow!("task not found"))?;
    let percent = if task.total_bytes > 0 {
        ((task.downloaded_bytes as f32) / (task.total_bytes as f32) * 100.0).min(100.0)
    } else {
        0.0
    };
    Ok(DownloadProgressInfo {
        task_id: task.task_id,
        model_id: task.model_id,
        status: task.status,
        downloaded_bytes: task.downloaded_bytes,
        total_bytes: task.total_bytes,
        percent,
        speed_bps: task.speed_bps,
        error: task.error,
    })
}

pub fn open_model_directory(app: &AppHandle) -> Result<String> {
    let root = models_root(app)?;
    std::process::Command::new("open")
        .arg(&root)
        .status()
        .with_context(|| format!("open {}", root.display()))?;
    Ok(root.display().to_string())
}

// ---------------------------------------------------------------------------
// Download helper
// ---------------------------------------------------------------------------

async fn stream_download_file(
    client: &reqwest::Client,
    url: &str,
    dst: &Path,
    task_id: &str,
) -> Result<()> {
    let response = client.get(url).send().await?.error_for_status()?;
    let content_len = response.content_length().unwrap_or(0);
    if content_len > 0 {
        update_task(task_id, |task| {
            task.total_bytes = task.total_bytes.saturating_add(content_len);
        });
    }

    if let Some(parent) = dst.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    let mut file = tokio::fs::File::create(dst).await?;
    let mut stream = response.bytes_stream();
    let started = std::time::Instant::now();
    let mut file_downloaded = 0u64;

    use futures_util::StreamExt;
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        file.write_all(&chunk).await?;
        let len = chunk.len() as u64;
        file_downloaded = file_downloaded.saturating_add(len);
        update_task(task_id, |task| {
            task.downloaded_bytes = task.downloaded_bytes.saturating_add(len);
            let elapsed = started.elapsed().as_secs_f64().max(0.001);
            task.speed_bps = (file_downloaded as f64) / elapsed;
        });
    }
    file.flush().await?;
    Ok(())
}
