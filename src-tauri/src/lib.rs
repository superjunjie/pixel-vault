mod archive;
mod crypto;
mod format;
mod models;
mod pipeline;
mod stego;

use std::sync::{Arc, Mutex};

use models::{
    CoverInspectResult, ExtractResult, HideRequest, HideResult, InspectRequest, InspectResult,
    ProgressEvent, ShardScanResult, SourceInfo,
};
use tauri::ipc::Channel;
use tauri::Manager;

struct StoredSession {
    id: String,
    bytes: Arc<Vec<u8>>,
}

#[derive(Default)]
struct AppState {
    session: Mutex<Option<StoredSession>>,
}

fn err_text(error: impl std::fmt::Display) -> String {
    format!("{error:#}")
}

#[tauri::command]
async fn inspect_covers(paths: Vec<String>) -> Result<CoverInspectResult, String> {
    tauri::async_runtime::spawn_blocking(move || pipeline::inspect_covers(paths))
        .await
        .map_err(|e| format!("后台任务异常终止: {e}"))?
        .map_err(err_text)
}

#[tauri::command]
async fn inspect_source(
    path: String,
    respect_gitignore: bool,
    include_git: bool,
) -> Result<SourceInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        pipeline::inspect_source(&path, respect_gitignore, include_git).map_err(err_text)
    })
    .await
    .map_err(|e| format!("后台任务异常终止: {e}"))?
}

#[tauri::command]
async fn generate_demo_covers(
    app: tauri::AppHandle,
    count: Option<u32>,
) -> Result<CoverInspectResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let cache = app
            .path()
            .app_cache_dir()
            .map_err(|e| format!("无法定位应用缓存目录: {e}"))?;
        let folder = cache.join(format!(
            "pixelvault-demo-{}",
            &hex_preview(&crypto::random_bytes::<8>()),
        ));
        let paths =
            pipeline::create_demo_cover_files(&folder, count.unwrap_or(4)).map_err(err_text)?;
        pipeline::inspect_covers(paths).map_err(err_text)
    })
    .await
    .map_err(|e| format!("后台任务异常终止: {e}"))?
}

#[tauri::command]
async fn hide_payload(
    request: HideRequest,
    on_progress: Channel<ProgressEvent>,
) -> Result<HideResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        pipeline::hide_payload(&request, |event| {
            let _ = on_progress.send(event);
        })
        .map_err(err_text)
    })
    .await
    .map_err(|e| format!("后台任务异常终止: {e}"))?
}

#[tauri::command]
async fn scan_shards(paths: Vec<String>) -> Result<ShardScanResult, String> {
    tauri::async_runtime::spawn_blocking(move || pipeline::scan_shards(paths))
        .await
        .map_err(|e| format!("后台任务异常终止: {e}"))?
        .map_err(err_text)
}

#[tauri::command]
async fn inspect_shards(
    request: InspectRequest,
    on_progress: Channel<ProgressEvent>,
    state: tauri::State<'_, AppState>,
) -> Result<InspectResult, String> {
    let bundle = tauri::async_runtime::spawn_blocking(move || {
        pipeline::decrypt_for_inspection(&request.paths, &request.password, |event| {
            let _ = on_progress.send(event);
        })
        .map_err(err_text)
    })
    .await
    .map_err(|e| format!("后台任务异常终止: {e}"))??;

    let session_id = hex_preview(&crypto::random_bytes::<16>());
    let archive_size = bundle.bytes.len() as u64;
    let mut guard = state
        .session
        .lock()
        .map_err(|_| "内部会话锁异常".to_string())?;
    *guard = Some(StoredSession {
        id: session_id.clone(),
        bytes: Arc::new(bundle.bytes),
    });
    let summary = bundle.summary;
    Ok(InspectResult {
        session_id,
        root_name: summary.root_name,
        archive_size,
        uncompressed_size: summary.uncompressed_size,
        file_count: summary.file_count,
        dir_count: summary.dir_count,
        skipped_symlinks: summary.skipped_symlinks,
        sha256: bundle.sha256,
        entries: summary.entries,
        truncated: summary.truncated,
        shard_count: bundle.shard_count,
    })
}

#[tauri::command]
async fn export_session(
    session_id: String,
    destination: String,
    overwrite: bool,
    state: tauri::State<'_, AppState>,
) -> Result<ExtractResult, String> {
    let bytes: Arc<Vec<u8>> = {
        let guard = state
            .session
            .lock()
            .map_err(|_| "内部会话锁异常".to_string())?;
        guard
            .as_ref()
            .filter(|session| session.id == session_id)
            .map(|session| Arc::clone(&session.bytes))
            .ok_or_else(|| "预览会话不存在或已更新，请重新点击“解密并预览”".to_string())?
    };

    let (destination, summary) = tauri::async_runtime::spawn_blocking(move || {
        pipeline::extract_bytes_to(bytes.as_slice(), &destination, overwrite).map_err(err_text)
    })
    .await
    .map_err(|e| format!("后台任务异常终止: {e}"))??;

    Ok(pipeline::extract_summary_to_result(destination, summary))
}

#[tauri::command]
fn open_path(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(&path, None::<&str>).map_err(err_text)
}

fn hex_preview(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            inspect_covers,
            inspect_source,
            generate_demo_covers,
            hide_payload,
            scan_shards,
            inspect_shards,
            export_session,
            open_path
        ])
        .run(tauri::generate_context!())
        .expect("error while running PixelVault");
}
