use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

/// Paths the user actually chose in a Graphite dialog. The absolute-path commands below
/// (`read_file_bytes`, `write_absolute_file`, `write_absolute_bytes`) exist ONLY to move
/// bytes to/from a file the user picked; a canvas, preset or compromised webview must not
/// be able to name `/home/user/.bashrc` and have it written. A dialog result is therefore
/// registered here with a TTL, and the trio refuses anything unregistered.
///
/// This is the standard sandbox shape (VS Code's dialog-grant model): the capability is
/// minted by the side that showed the dialog, never by the side that asks to write.
/// Chosen paths stay valid for 15 minutes so a multi-file export or a re-run of the same
/// node does not need a fresh dialog; after that, the user is asked again.
const DIALOG_GRANT_TTL: Duration = Duration::from_secs(15 * 60);

static DIALOG_GRANTS: LazyLock<Mutex<HashMap<PathBuf, Instant>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// Canonicalise a dialog result. A save-dialog path may not exist yet, so fall back to
/// canonicalising the parent and re-joining the file name (kills symlink tricks either way).
fn canonicalize_grantable(path: &Path) -> Option<PathBuf> {
    if let Ok(canon) = fs::canonicalize(path) {
        return Some(canon);
    }
    let parent = path.parent()?;
    let file = path.file_name()?;
    Some(fs::canonicalize(parent).ok()?.join(file))
}

pub fn grant_dialog_path(raw: &str) {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return;
    }
    if let Some(canon) = canonicalize_grantable(Path::new(trimmed)) {
        if let Ok(mut grants) = DIALOG_GRANTS.lock() {
            grants.insert(canon, Instant::now());
        }
    }
}

fn is_granted(raw: &str) -> bool {
    let Some(canon) = canonicalize_grantable(Path::new(raw.trim())) else {
        return false;
    };
    let Ok(mut grants) = DIALOG_GRANTS.lock() else {
        return false;
    };
    // Opportunistic prune: the map is bounded by dialogs shown, but a long-lived session
    // should not accumulate stale entries forever.
    grants.retain(|_, minted| minted.elapsed() < DIALOG_GRANT_TTL);
    grants.contains_key(&canon)
}

#[cfg(test)]
mod grant_tests {
    use super::*;

    #[test]
    fn absolute_paths_are_refused_until_a_dialog_grants_them() {
        let dir = std::env::temp_dir().join(format!("grants-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let f = dir.join("export.md");
        fs::write(&f, b"x").unwrap();
        let p = f.to_string_lossy().into_owned();

        assert!(!is_granted(&p), "unwitnessed path must be refused");
        assert!(require_dialog_grant(&p).is_err());

        grant_dialog_path(&p);
        assert!(is_granted(&p), "dialog-picked path must be accepted");
        assert!(require_dialog_grant(&p).is_ok());

        // A sibling nobody picked is still refused (the grant is per file, not per directory).
        let other = dir.join("other.md");
        assert!(!is_granted(&other.to_string_lossy()));

        // Empty / non-existent-with-no-parent paths can never be granted by accident.
        grant_dialog_path("   ");
        assert!(!is_granted("   "));
        fs::remove_dir_all(&dir).ok();
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryEntryInfo {
    pub name: String,
    pub rel_path: String,
    pub is_dir: bool,
    pub size: u64,
}

fn reject_parent_traversal(rel: &Path) -> Result<(), String> {
    for comp in rel.components() {
        if matches!(comp, Component::ParentDir) {
            return Err("Path traversal ('..') outside project_root is forbidden.".to_string());
        }
    }
    Ok(())
}

/// Strictly canonicalizes `project_root` and ensures any relative path stays inside `project_root`.
/// Explicit dialog-picked absolute paths remain allowed for direct file loads/saves.
fn resolve_safe_path(project_root: &str, relative_path: &str, must_exist: bool) -> Result<PathBuf, String> {
    let rel = Path::new(relative_path);
    if rel.is_absolute() {
        if must_exist {
            return fs::canonicalize(rel).map_err(|e| format!("Failed to resolve {:?}: {}", rel, e));
        }
        return Ok(rel.to_path_buf());
    }

    reject_parent_traversal(rel)?;
    let canon_root = fs::canonicalize(project_root)
        .map_err(|e| format!("Invalid project_root {:?}: {}", project_root, e))?;
    let joined = canon_root.join(rel);

    if must_exist {
        let canon_target = fs::canonicalize(&joined)
            .map_err(|e| format!("Failed to resolve {:?}: {}", joined, e))?;
        if !canon_target.starts_with(&canon_root) {
            return Err("Resolved path escapes project_root.".to_string());
        }
        return Ok(canon_target);
    }

    // For writes where the file or parent folders may not exist yet, verify the deepest existing ancestor
    let mut ancestor = joined.as_path();
    while !ancestor.exists() {
        ancestor = ancestor
            .parent()
            .ok_or_else(|| "Target path has no valid ancestor inside project_root.".to_string())?;
    }
    let canon_ancestor = fs::canonicalize(ancestor)
        .map_err(|e| format!("Failed to resolve ancestor {:?}: {}", ancestor, e))?;
    if !canon_ancestor.starts_with(&canon_root) {
        return Err("Target write path escapes project_root.".to_string());
    }
    Ok(joined)
}

#[tauri::command]
pub fn read_text_file(project_root: String, relative_path: String) -> Result<String, String> {
    let target = resolve_safe_path(&project_root, &relative_path, true)?;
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
    require_dialog_grant(&path)?;
    let target = PathBuf::from(&path);
    fs::read(&target).map_err(|e| format!("Failed to read {:?}: {}", target, e))
}

fn require_dialog_grant(path: &str) -> Result<(), String> {
    if is_granted(path) {
        return Ok(());
    }
    Err(
        "This absolute path was not chosen in a Graphite dialog (grants expire after 15 minutes).          Pick or save the file again."
            .to_string(),
    )
}

#[tauri::command]
pub fn write_text_file(
    project_root: String,
    relative_path: String,
    content: String,
) -> Result<(), String> {
    let target = resolve_safe_path(&project_root, &relative_path, false)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create dir: {}", e))?;
    }
    fs::write(&target, content).map_err(|e| format!("Failed to write {:?}: {}", target, e))
}

#[tauri::command]
pub fn write_absolute_file(path: String, content: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if !target.is_absolute() {
        return Err("write_absolute_file requires an explicit absolute path.".to_string());
    }
    require_dialog_grant(&path)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create dir: {}", e))?;
    }
    fs::write(&target, content).map_err(|e| format!("Failed to write {:?}: {}", target, e))
}

#[tauri::command]
pub fn write_absolute_bytes(path: String, bytes: Vec<u8>) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if !target.is_absolute() {
        return Err("write_absolute_bytes requires an explicit absolute path.".to_string());
    }
    require_dialog_grant(&path)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create dir: {}", e))?;
    }
    fs::write(&target, bytes).map_err(|e| format!("Failed to write {:?}: {}", target, e))
}

#[tauri::command]
pub fn list_directory_entries(
    project_root: String,
    sub_dir: Option<String>,
) -> Result<Vec<DirectoryEntryInfo>, String> {
    let base = match &sub_dir {
        Some(sub) if !sub.trim().is_empty() => resolve_safe_path(&project_root, sub.trim(), true)?,
        _ => fs::canonicalize(&project_root)
            .map_err(|e| format!("Invalid project_root {:?}: {}", project_root, e))?,
    };
    let canon_root = fs::canonicalize(&project_root)
        .map_err(|e| format!("Invalid project_root {:?}: {}", project_root, e))?;

    let mut entries_out = Vec::new();
    let rd = fs::read_dir(&base).map_err(|e| format!("read_dir failed: {}", e))?;
    for entry in rd.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()).map(|s| s.to_string()) else {
            continue;
        };
        if name.starts_with('.') || name == "node_modules" || name == "target" || name == "__pycache__" {
            continue;
        }
        let meta = entry.metadata().ok();
        let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
        let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let rel_path = path
            .strip_prefix(&canon_root)
            .map(|r| r.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| name.clone());
        entries_out.push(DirectoryEntryInfo {
            name,
            rel_path,
            is_dir,
            size,
        });
    }
    entries_out.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(entries_out)
}

#[tauri::command]
pub fn list_project_files(
    project_root: String,
    sub_dir: Option<String>,
) -> Result<Vec<String>, String> {
    let base = match sub_dir {
        Some(sub) if !sub.is_empty() => resolve_safe_path(&project_root, &sub, true)?,
        _ => fs::canonicalize(&project_root)
            .map_err(|e| format!("Invalid project_root {:?}: {}", project_root, e))?,
    };
    if !base.exists() {
        return Ok(vec![]);
    }
    let mut results = Vec::new();
    collect_files(&base, &base, &mut results, 0)?;
    results.sort();
    Ok(results)
}

fn collect_files(root: &Path, dir: &Path, out: &mut Vec<String>, depth: usize) -> Result<(), String> {
    if depth > 8 || out.len() >= 2500 {
        return Ok(());
    }
    let entries = fs::read_dir(dir).map_err(|e| format!("read_dir failed: {}", e))?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.is_dir() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if name.starts_with('.') || name == "node_modules" || name == "target" || name == "__pycache__" {
                    continue;
                }
            }
            collect_files(root, &path, out, depth + 1)?;
        } else if let Ok(rel) = path.strip_prefix(root) {
            out.push(rel.to_string_lossy().replace('\\', "/"));
            if out.len() >= 2500 {
                break;
            }
        }
    }
    Ok(())
}
