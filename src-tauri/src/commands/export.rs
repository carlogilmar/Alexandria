use crate::error::{AppError, AppResult};

#[tauri::command]
pub async fn save_binary_file(path: String, bytes: Vec<u8>) -> AppResult<()> {
    if path.trim().is_empty() {
        return Err(AppError::BadInput("path cannot be empty".into()));
    }
    std::fs::write(&path, bytes)?;
    Ok(())
}

/// Read a file's raw bytes (used to "download" a check-in GIF: read it, then
/// write it to a user-chosen path via the native save dialog).
#[tauri::command]
pub async fn read_binary_file(path: String) -> AppResult<Vec<u8>> {
    if path.trim().is_empty() {
        return Err(AppError::BadInput("path cannot be empty".into()));
    }
    std::fs::read(&path).map_err(Into::into)
}

// Copy a PNG (raw bytes) to the OS clipboard. WKWebView blocks
// navigator.clipboard.write() for images (NotAllowedError), so the blueprint
// "Copy PNG" path routes through here. `Image::from_bytes` decodes the PNG
// (tauri `image-png` feature) into RGBA, which the clipboard plugin needs.
#[tauri::command]
pub async fn copy_image_to_clipboard(app: tauri::AppHandle, bytes: Vec<u8>) -> AppResult<()> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    let image = tauri::image::Image::from_bytes(&bytes)
        .map_err(|e| AppError::Other(format!("could not decode image: {e}")))?;
    app.clipboard()
        .write_image(&image)
        .map_err(|e| AppError::Other(format!("could not write to clipboard: {e}")))?;
    Ok(())
}
