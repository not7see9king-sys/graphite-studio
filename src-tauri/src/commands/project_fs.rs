use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn resolve_safe_path(project_root: &str, relative_path: &str) -> Result<PathBuf, String> {
    let root = PathBuf::from(project_root);
    let candidate = if Path::new(relative_path).is_absolute() {
        PathBuf::from(relative_path)
    } else {
        root.join(relative_path)
    };
    Ok(candidate)
}

#[tauri::command]
pub fn read_text_file(project_root: String, relative_path: String) -> Result<String, String> {
    let target = resolve_safe_path(&project_root, &relative_path)?;
    if target
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("pdf"))
        .unwrap_or(false)
    {
        if let Ok(out) = Command::new("pdftotext").arg(&target).arg("-").output() {
            if out.status.success() {
                return Ok(String::from_utf8_lossy(&out.stdout).to_string());
            }
        }
    }
    fs::read_to_string(&target).map_err(|e| format!("Failed to read {:?}: {}", target, e))
}

#[tauri::command]
pub fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    let target = PathBuf::from(&path);
    fs::read(&target).map_err(|e| format!("Failed to read {:?}: {}", target, e))
}

#[tauri::command]
pub fn write_text_file(
    project_root: String,
    relative_path: String,
    content: String,
) -> Result<(), String> {
    let target = resolve_safe_path(&project_root, &relative_path)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create dir: {}", e))?;
    }
    fs::write(&target, content).map_err(|e| format!("Failed to write {:?}: {}", target, e))
}

#[tauri::command]
pub fn list_project_files(
    project_root: String,
    sub_dir: Option<String>,
) -> Result<Vec<String>, String> {
    let base = match sub_dir {
        Some(sub) if !sub.is_empty() => PathBuf::from(&project_root).join(sub),
        _ => PathBuf::from(&project_root),
    };
    if !base.exists() {
        return Ok(vec![]);
    }
    let mut results = Vec::new();
    collect_files(&base, &base, &mut results)?;
    results.sort();
    Ok(results)
}

fn collect_files(root: &Path, dir: &Path, out: &mut Vec<String>) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| format!("read_dir failed: {}", e))?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.is_dir() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if name.starts_with('.') || name == "node_modules" || name == "target" {
                    continue;
                }
            }
            collect_files(root, &path, out)?;
        } else if let Ok(rel) = path.strip_prefix(root) {
            out.push(rel.to_string_lossy().replace('\\', "/"));
        }
    }
    Ok(())
}
