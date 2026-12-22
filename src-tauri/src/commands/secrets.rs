use serde_json::{Map, Value};
use std::fs;
use std::path::PathBuf;
#[cfg(any(target_os = "linux", target_os = "macos"))]
use std::process::Command;
#[cfg(target_os = "linux")]
use std::io::Write;
#[cfg(target_os = "linux")]
use std::process::Stdio;
use tauri::{AppHandle, Manager};

const KEYRING_SERVICE: &str = "studio.graphite.desktop";

fn secrets_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Unable to resolve app_config_dir: {}", e))?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("secrets.json"))
}

fn try_os_keyring_get(key_name: &str) -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        let out = Command::new("secret-tool")
            .args(["lookup", "service", KEYRING_SERVICE, "account", key_name])
            .output()
            .ok()?;
        if out.status.success() {
            let val = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !val.is_empty() {
                return Some(val);
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        let out = Command::new("security")
            .args(["find-generic-password", "-s", KEYRING_SERVICE, "-a", key_name, "-w"])
            .output()
            .ok()?;
        if out.status.success() {
            let val = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !val.is_empty() {
                return Some(val);
            }
        }
    }
    None
}

fn try_os_keyring_set(key_name: &str, value: &str) -> bool {
    #[cfg(target_os = "linux")]
    {
        if value.trim().is_empty() {
            return Command::new("secret-tool")
                .args(["clear", "service", KEYRING_SERVICE, "account", key_name])
                .status()
                .map(|s| s.success())
                .unwrap_or(false);
        }
        if let Ok(mut child) = Command::new("secret-tool")
            .args([
                "store",
                "--label",
                &format!("Graphite Studio ({})", key_name),
                "service",
                KEYRING_SERVICE,
                "account",
                key_name,
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
        {
            if let Some(mut stdin) = child.stdin.take() {
                let _ = stdin.write_all(value.as_bytes());
            }
            if let Ok(st) = child.wait() {
                return st.success();
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if value.trim().is_empty() {
            return Command::new("security")
                .args(["delete-generic-password", "-s", KEYRING_SERVICE, "-a", key_name])
                .status()
                .map(|s| s.success())
                .unwrap_or(false);
        }
        return Command::new("security")
            .args(["add-generic-password", "-U", "-s", KEYRING_SERVICE, "-a", key_name, "-w", value])
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
    }
    false
}

pub fn load_secret_internal(app: &AppHandle, key_name: &str) -> Result<Option<String>, String> {
    if let Some(val) = try_os_keyring_get(key_name) {
        return Ok(Some(val));
    }
    let path = secrets_path(app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let map: Map<String, Value> = serde_json::from_str(&raw).unwrap_or_default();
    Ok(map.get(key_name).and_then(|v| v.as_str()).map(|s| s.to_string()))
}

#[tauri::command]
pub fn get_secret(app: AppHandle, key_name: String) -> Result<Option<String>, String> {
    load_secret_internal(&app, &key_name)
}

#[tauri::command]
pub fn set_secret(app: AppHandle, key_name: String, value: String) -> Result<(), String> {
    let saved_in_keyring = try_os_keyring_set(&key_name, &value);
    let path = secrets_path(&app)?;
    let mut map: Map<String, Value> = if path.exists() {
        let raw = fs::read_to_string(&path).unwrap_or_else(|_| "{}".into());
        serde_json::from_str(&raw).unwrap_or_default()
    } else {
        Map::new()
    };
    if value.trim().is_empty() || saved_in_keyring {
        // When stored securely in OS keyring, remove plaintext copy from fallback JSON
        map.remove(&key_name);
    } else {
        map.insert(key_name, Value::String(value));
    }
    let serialized = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    fs::write(&path, serialized).map_err(|e| e.to_string())?;

    // Restrict fallback file permissions to owner-only (0600) on Unix
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}
