use futures_util::StreamExt;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInstallResult {
    pub status: String,
    pub path: Option<String>,
    pub will_restart: bool,
    pub message: String,
}

fn validate_update_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    let allowed = trimmed.starts_with("https://github.com/not7see9king-sys/graphite-studio/")
        || trimmed.starts_with("https://objects.githubusercontent.com/")
        || trimmed.starts_with("https://release-assets.githubusercontent.com/");
    if !allowed {
        return Err(
            "Security Guard: Update downloads are restricted to official Graphite Studio GitHub Releases."
                .to_string(),
        );
    }
    Ok(())
}

fn sanitize_asset_name(name: &str) -> String {
    let base = PathBuf::from(name)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("GraphiteStudio-Update")
        .to_string();
    let cleaned: String = base
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    if cleaned.is_empty() {
        "GraphiteStudio-Update".to_string()
    } else {
        cleaned
    }
}

#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    download_url: String,
    asset_name: String,
) -> Result<UpdateInstallResult, String> {
    validate_update_url(&download_url)?;
    let safe_name = sanitize_asset_name(&asset_name);

    let client = reqwest::Client::builder()
        .user_agent("Graphite-Studio-Updater/0.9.0")
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))?;

    let resp = client
        .get(download_url.trim())
        .send()
        .await
        .map_err(|e| format!("Failed to connect to GitHub Releases: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Update download failed with HTTP {}", resp.status()));
    }

    let total = resp.content_length().unwrap_or(0);

    // Determine target staging path
    let running_appimage = std::env::var("APPIMAGE").ok().filter(|s| !s.trim().is_empty());
    let dest_path: PathBuf = if let Some(ref ai_path) = running_appimage {
        PathBuf::from(format!("{}.update", ai_path))
    } else if cfg!(target_os = "windows") {
        std::env::temp_dir().join(&safe_name)
    } else {
        std::env::var("HOME")
            .map(|h| PathBuf::from(h).join("Downloads").join(&safe_name))
            .unwrap_or_else(|_| std::env::temp_dir().join(&safe_name))
    };

    if let Some(parent) = dest_path.parent() {
        let _ = fs::create_dir_all(parent);
    }

    let mut file = fs::File::create(&dest_path)
        .map_err(|e| format!("Failed to create update file {:?}: {}", dest_path, e))?;

    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;
    let mut last_pct: u8 = 255;

    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("Download interrupted: {}", e))?;
        file.write_all(&bytes)
            .map_err(|e| format!("Disk write error: {}", e))?;
        downloaded += bytes.len() as u64;
        let pct = if total > 0 {
            ((downloaded.saturating_mul(100)) / total).min(100) as u8
        } else {
            50
        };
        if pct != last_pct {
            last_pct = pct;
            let _ = app.emit(
                "update-download-progress",
                UpdateProgressEvent {
                    downloaded,
                    total,
                    percent: pct,
                },
            );
        }
    }
    file.flush().map_err(|e| format!("Flush error: {}", e))?;
    drop(file);

    if downloaded < 1024 {
        let _ = fs::remove_file(&dest_path);
        return Err("Downloaded update payload was unexpectedly small; aborted.".to_string());
    }

    // 1. Linux AppImage self-replacement & instant restart
    #[cfg(target_os = "linux")]
    if let Some(ai_path) = running_appimage {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&dest_path, fs::Permissions::from_mode(0o755))
            .map_err(|e| format!("chmod failed: {}", e))?;
        let target = PathBuf::from(&ai_path);
        fs::rename(&dest_path, &target)
            .map_err(|e| format!("Failed to swap AppImage {:?}: {}", target, e))?;

        let spawn_target = target.clone();
        let app_for_exit = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(600));
            let _ = Command::new(&spawn_target).spawn();
            app_for_exit.exit(0);
        });

        return Ok(UpdateInstallResult {
            status: "restarting".to_string(),
            path: Some(ai_path),
            will_restart: true,
            message: "AppImage updated cleanly. Restarting Graphite Studio now...".to_string(),
        });
    }

    // 2. Windows (.exe NSIS / .msi) installer launch & exit to complete upgrade
    #[cfg(target_os = "windows")]
    {
        let lower = safe_name.to_ascii_lowercase();
        if lower.ends_with(".msi") {
            let _ = Command::new("msiexec")
                .args(["/i", &dest_path.to_string_lossy()])
                .spawn();
        } else {
            let _ = Command::new(&dest_path).spawn();
        }
        let app_for_exit = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(900));
            app_for_exit.exit(0);
        });
        return Ok(UpdateInstallResult {
            status: "installer-launched".to_string(),
            path: Some(dest_path.to_string_lossy().to_string()),
            will_restart: true,
            message: "Windows installer launched. Closing Graphite Studio so the update can finish...".to_string(),
        });
    }

    // 3. macOS (.dmg) or Linux (.deb / .rpm / local dev binary): open downloaded installer
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("open").arg(&dest_path).spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = Command::new("xdg-open").arg(&dest_path).spawn();
    }

    Ok(UpdateInstallResult {
        status: "downloaded".to_string(),
        path: Some(dest_path.to_string_lossy().to_string()),
        will_restart: false,
        message: format!(
            "Update downloaded to {}. Complete the package prompt and restart Graphite Studio to see What's New.",
            dest_path.to_string_lossy()
        ),
    })
}

#[tauri::command]
pub fn relaunch_app(app: AppHandle) {
    app.restart();
}
