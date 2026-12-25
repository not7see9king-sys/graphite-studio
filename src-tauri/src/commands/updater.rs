use crate::commands::local_bridges::sha256_bytes;
use futures_util::StreamExt;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use tauri::{AppHandle, Emitter};

/// Only artifacts published under this repository's own release path may be installed.
/// GitHub's CDN hosts (objects.githubusercontent.com / release-assets.githubusercontent.com)
/// serve assets for every repository on the platform and are therefore NOT trustworthy
/// allowlist entries; reqwest follows the redirect from github.com to the CDN by itself.
const RELEASE_DOWNLOAD_PREFIX: &str =
    "https://github.com/not7see9king-sys/graphite-studio/releases/download/";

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
    if !trimmed.starts_with(RELEASE_DOWNLOAD_PREFIX) {
        return Err(
            "Security Guard: Update downloads are restricted to this repository's GitHub Release assets."
                .to_string(),
        );
    }
    if trimmed.contains("..") || trimmed.contains(char::is_whitespace) {
        return Err("Security Guard: Malformed update URL.".to_string());
    }
    Ok(())
}

/// Normalises a published digest (`sha256:<hex>` or bare hex) and rejects anything malformed.
/// The digest is mandatory: an artifact whose hash cannot be checked is never executed.
fn parse_expected_sha256(raw: &str) -> Result<String, String> {
    let body = raw.trim();
    let hex = body
        .strip_prefix("sha256:")
        .or_else(|| body.strip_prefix("sha256="))
        .unwrap_or(body)
        .trim()
        .to_ascii_lowercase();
    if hex.len() != 64 || !hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(
            "Security Guard: The release did not publish a valid SHA-256 digest for this asset; refusing to install."
                .to_string(),
        );
    }
    Ok(hex)
}

fn sha256_hex_of_file(path: &PathBuf) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("Failed to read downloaded update: {}", e))?;
    Ok(sha256_bytes(&bytes)
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect::<String>())
}

/// Constant-time-ish comparison; the lengths are fixed at 64 hex characters.
fn digest_matches(actual: &str, expected: &str) -> bool {
    if actual.len() != expected.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (a, b) in actual.bytes().zip(expected.bytes()) {
        diff |= a ^ b;
    }
    diff == 0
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
    expected_sha256: Option<String>,
) -> Result<UpdateInstallResult, String> {
    validate_update_url(&download_url)?;
    let expected_digest = parse_expected_sha256(expected_sha256.as_deref().unwrap_or_default())?;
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

    // Integrity gate: verify the bytes against the digest published with the release
    // BEFORE anything is chmod'd, renamed, or handed to an OS installer.
    let actual_digest = sha256_hex_of_file(&dest_path)?;
    if !digest_matches(&actual_digest, &expected_digest) {
        let _ = fs::remove_file(&dest_path);
        return Err(format!(
            "Security Guard: Update digest mismatch (expected {}, got {}). The download was discarded and nothing was installed.",
            expected_digest, actual_digest
        ));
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_cdn_and_foreign_hosts() {
        // GitHub's shared CDN hosts serve any repository's assets: never an allowlist entry.
        assert!(validate_update_url("https://objects.githubusercontent.com/abc/evil.exe").is_err());
        assert!(validate_update_url(
            "https://release-assets.githubusercontent.com/x/graphite-studio/setup.exe"
        )
        .is_err());
        assert!(validate_update_url("https://github.com/someone-else/graphite-studio/releases/download/v1/a.AppImage").is_err());
        assert!(validate_update_url("http://github.com/not7see9king-sys/graphite-studio/releases/download/v1/a.AppImage").is_err());
    }

    #[test]
    fn accepts_only_own_release_assets() {
        assert!(validate_update_url(
            "https://github.com/not7see9king-sys/graphite-studio/releases/download/v0.9.1-beta/Graphite-Studio_0.9.1_amd64.AppImage"
        )
        .is_ok());
    }

    #[test]
    fn digest_parsing_accepts_published_forms_and_rejects_junk() {
        let hex = "a".repeat(64);
        assert_eq!(parse_expected_sha256(&format!("sha256:{}", hex)).unwrap(), hex);
        assert_eq!(parse_expected_sha256(&format!("sha256={}", hex)).unwrap(), hex);
        assert_eq!(parse_expected_sha256(&hex.to_uppercase()).unwrap(), hex);
        assert!(parse_expected_sha256("").is_err());
        assert!(parse_expected_sha256("deadbeef").is_err());
        assert!(parse_expected_sha256(&"z".repeat(64)).is_err());
    }

    #[test]
    fn digest_comparison_detects_any_difference() {
        let good = "b".repeat(64);
        assert!(digest_matches(&good, &good));
        let mut bad = good.clone();
        bad.replace_range(63..64, "c");
        assert!(!digest_matches(&bad, &good));
        assert!(!digest_matches("b", &good));
    }

    #[test]
    fn known_sha256_vector_matches() {
        // sha256("abc")
        let digest: String = sha256_bytes(b"abc").iter().map(|b| format!("{:02x}", b)).collect();
        assert_eq!(
            digest,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
