mod model_manager;
mod tts;

use serde::Serialize;
use std::sync::Mutex;
use tauri::Manager;

// ---------------------------------------------------------------------------
// App state — cached per-kind configs to avoid rescanning on every command
// ---------------------------------------------------------------------------

#[derive(Default)]
pub struct TtsState {
    pub config: Mutex<Option<tts::TtsConfig>>,
}

impl TtsState {
    pub fn get_or_detect(&self, app: &tauri::AppHandle) -> Result<tts::TtsConfig, CommandError> {
        let mut guard = self.config.lock().unwrap();
        if let Some(cfg) = guard.as_ref() {
            return Ok(cfg.clone());
        }
        let cfg = tts::TtsConfig::detect(app)?;
        *guard = Some(cfg.clone());
        Ok(cfg)
    }

    pub fn invalidate(&self) {
        *self.config.lock().unwrap() = None;
    }
}

// ---------------------------------------------------------------------------
// Error type
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone)]
pub struct CommandError {
    pub message: String,
}

impl<E: std::fmt::Display> From<E> for CommandError {
    fn from(err: E) -> Self {
        Self {
            message: err.to_string(),
        }
    }
}

type CmdResult<T> = Result<T, CommandError>;

// ---------------------------------------------------------------------------
// TTS commands
// ---------------------------------------------------------------------------

#[tauri::command]
fn list_voices(app: tauri::AppHandle) -> CmdResult<Vec<tts::VoiceInfo>> {
    let state = app.state::<TtsState>();
    Ok(state.get_or_detect(&app)?.voices())
}

#[tauri::command]
fn get_model_info(app: tauri::AppHandle) -> CmdResult<tts::ModelInfo> {
    let state = app.state::<TtsState>();
    Ok(state.get_or_detect(&app)?.model_info())
}

#[derive(serde::Deserialize)]
pub struct SynthesizeParams {
    pub text: String,
    pub speaker_id: i32,
    pub speed: f32,
}

#[tauri::command]
async fn synthesize(
    app: tauri::AppHandle,
    params: SynthesizeParams,
) -> CmdResult<tts::SynthesisResult> {
    let cfg = app.state::<TtsState>().get_or_detect(&app)?;
    let res = tokio::task::spawn_blocking(move || cfg.synthesize(&params))
        .await
        .map_err(|e| CommandError {
            message: format!("join error: {e}"),
        })??;
    Ok(res)
}

#[tauri::command]
fn save_audio_as(src_path: String, dst_path: String) -> CmdResult<()> {
    std::fs::copy(&src_path, &dst_path)?;
    Ok(())
}

#[tauri::command]
fn open_history_directory() -> CmdResult<String> {
    Ok(tts::open_audio_directory()?)
}

// ---------------------------------------------------------------------------
// Model management commands
// ---------------------------------------------------------------------------

#[tauri::command]
fn get_model_status(app: tauri::AppHandle) -> CmdResult<model_manager::ModelStatusInfo> {
    Ok(model_manager::get_model_status(
        &app,
        model_manager::ModelKind::Tts,
    )?)
}

#[tauri::command]
fn list_model_sources() -> Vec<model_manager::ModelSourceInfo> {
    model_manager::list_model_sources()
}

#[tauri::command]
fn list_available_models(
    app: tauri::AppHandle,
    source_id: String,
) -> CmdResult<Vec<model_manager::AvailableModelInfo>> {
    Ok(model_manager::list_available_models(&app, &source_id)?)
}

#[tauri::command]
fn start_model_download(
    app: tauri::AppHandle,
    source_id: String,
    model_id: String,
) -> CmdResult<String> {
    Ok(model_manager::start_model_download(app, source_id, model_id)?)
}

#[tauri::command]
fn get_download_progress(task_id: String) -> CmdResult<model_manager::DownloadProgressInfo> {
    Ok(model_manager::get_download_progress(&task_id)?)
}

#[tauri::command]
fn open_model_directory(app: tauri::AppHandle) -> CmdResult<String> {
    Ok(model_manager::open_model_directory(&app)?)
}

#[tauri::command]
fn list_downloaded_models(
    app: tauri::AppHandle,
) -> CmdResult<Vec<model_manager::AvailableModelInfo>> {
    Ok(model_manager::list_downloaded_models(&app)?)
}

#[tauri::command]
fn set_active_model(app: tauri::AppHandle, model_id: String) -> CmdResult<()> {
    model_manager::set_active_model(&app, &model_id)?;
    // Invalidate cached TTS config so next command redetects
    app.state::<TtsState>().invalidate();
    Ok(())
}

// ---------------------------------------------------------------------------
// Tauri setup
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            app.manage(TtsState::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // tts
            list_voices,
            get_model_info,
            synthesize,
            save_audio_as,
            open_history_directory,
            // model management
            get_model_status,
            list_model_sources,
            list_available_models,
            start_model_download,
            get_download_progress,
            open_model_directory,
            list_downloaded_models,
            set_active_model,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
