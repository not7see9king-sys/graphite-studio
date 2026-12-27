//! Vault filing: put a produced asset where the vault rules say it belongs, and keep a ledger.
//!
//! The vault at `/mnt/y/Blender Assets` has strong conventions - numbered by licence strength,
//! one source per folder, `SOURCE.txt` beside the files, and "never mix tiers inside a folder" -
//! but no machine-readable record of what was actually filed. `INDEX.md` explains the tiers;
//! nothing lists the assets. That is what this module adds:
//!
//!   * `00_INDEX/ASSETS.jsonl` - append-only ledger, one record per filed asset. Append-only
//!     because a filing must never be able to corrupt the history of the ones before it.
//!   * `00_INDEX/ASSETS.md`   - a table regenerated from the ledger, so the human view cannot
//!     drift from the machine view.
//!   * `SOURCE.txt` inside every new folder, matching the vault's own convention.
//!
//! Two rules are enforced rather than assumed: a folder is never overwritten (a name collision
//! becomes `-2`), and an asset whose bytes are already filed is reported as a duplicate instead
//! of being copied again.

use crate::commands::local_bridges::sha256_bytes;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const DEFAULT_VAULT: &str = "/mnt/y/Blender Assets";
const INDEX_DIR: &str = "00_INDEX";
const LEDGER_FILE: &str = "ASSETS.jsonl";
const TABLE_FILE: &str = "ASSETS.md";
const INBOX_PREFIX: &str = "08";

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileEntry {
    pub path: String,
    pub bytes: u64,
    pub sha256: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct AssetRecord {
    pub name: String,
    pub category: String,
    pub folder: String,
    pub filed_at: String,
    pub source: String,
    pub licence: String,
    pub tags: Vec<String>,
    pub note: String,
    pub files: Vec<FileEntry>,
    pub bytes_total: u64,
    pub duplicate_of: Option<String>,
}

/// `GRAPHITE_VAULT` wins so the app can be pointed at a test vault or another disk.
pub fn vault_root() -> Result<PathBuf, String> {
    let root = std::env::var("GRAPHITE_VAULT").unwrap_or_else(|_| DEFAULT_VAULT.to_string());
    let path = PathBuf::from(root);
    if !path.is_dir() {
        return Err(format!(
            "VAULT_NOT_FOUND: {} is not mounted. Attach the drive or set GRAPHITE_VAULT.",
            path.display()
        ));
    }
    Ok(path)
}

pub fn slugify(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut last_dash = true; // suppresses a leading dash
    for ch in name.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "asset".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

/// Category folders are discovered, not hardcoded: the vault is allowed to grow a 09_.
/// Accepts "07", "07_AI_Generated" or "ai generated". Unknown input lands in the inbox.
pub fn resolve_category(root: &Path, wanted: &str) -> String {
    let entries = match std::fs::read_dir(root) {
        Ok(e) => e,
        Err(_) => return INBOX_PREFIX.to_string(),
    };
    let mut categories: Vec<String> = entries
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|name| name.len() > 2 && name.as_bytes()[0].is_ascii_digit())
        .collect();
    categories.sort();

    let want = wanted.trim();
    if want.is_empty() {
        return categories
            .iter()
            .find(|c| c.starts_with(INBOX_PREFIX))
            .cloned()
            .unwrap_or_else(|| INBOX_PREFIX.to_string());
    }
    let lowered = want.to_ascii_lowercase();
    categories
        .iter()
        .find(|c| {
            let lower = c.to_ascii_lowercase();
            lower == lowered
                || lower.starts_with(&format!("{want}_"))
                || lower.replace('_', " ").contains(&lowered.replace('_', " "))
        })
        .cloned()
        .or_else(|| {
            // A bare prefix that matches nothing: fall back honestly to the inbox.
            categories
                .iter()
                .find(|c| c.starts_with(INBOX_PREFIX))
                .cloned()
        })
        .unwrap_or_else(|| INBOX_PREFIX.to_string())
}

fn ledger_path(root: &Path) -> PathBuf {
    root.join(INDEX_DIR).join(LEDGER_FILE)
}

pub fn load_ledger(root: &Path) -> Vec<AssetRecord> {
    let text = std::fs::read_to_string(ledger_path(root)).unwrap_or_default();
    text.lines()
        .filter(|l| !l.trim().is_empty())
        // A malformed line must not blind the whole ledger: skip it, keep the rest.
        .filter_map(|l| serde_json::from_str::<AssetRecord>(l).ok())
        .collect()
}

fn find_duplicate<'a>(records: &'a [AssetRecord], shas: &[String]) -> Option<&'a AssetRecord> {
    if shas.is_empty() {
        return None;
    }
    records
        .iter()
        .find(|r| shas.iter().all(|s| r.files.iter().any(|f| &f.sha256 == s)))
}

/// Regenerated, never hand-edited. Newest first, capped so the file stays readable.
pub fn render_table(records: &[AssetRecord]) -> String {
    let mut sorted: Vec<&AssetRecord> = records.iter().collect();
    sorted.sort_by(|a, b| b.filed_at.cmp(&a.filed_at));

    let mut out = String::from(
        "# Asset ledger\n\n\
         Generated from `ASSETS.jsonl` by Graphite Studio. Do not hand-edit - refile the asset.\n\n",
    );
    out.push_str(&format!("{} asset(s) filed.\n\n", sorted.len()));
    out.push_str("| Filed | Asset | Tier | Files | Size | Source |\n|---|---|---|---|---|---|\n");
    for record in sorted.iter().take(300) {
        let mb = record.bytes_total as f64 / 1_048_576.0;
        let size = if mb >= 1.0 {
            format!("{mb:.1} MB")
        } else {
            format!("{:.0} KB", record.bytes_total as f64 / 1024.0)
        };
        out.push_str(&format!(
            "| {} | `{}` | `{}` | {} | {} | {} |\n",
            // ISO stamps show their date part; a legacy epoch entry still renders something.
            &record.filed_at[..record.filed_at.len().min(10)],
            record.name,
            record.category,
            record.files.len(),
            size,
            if record.source.is_empty() { "-" } else { &record.source }
        ));
    }
    out
}

/// Days since 1970-01-01 to (year, month, day), after Howard Hinnant's civil_from_days.
/// Written out because the ledger is read by humans and "1798372483" is not a date.
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// `YYYY-MM-DDTHH:MM:SSZ`, UTC, sortable as a string and readable in the table.
pub fn now_iso() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let (y, m, d) = civil_from_days(secs.div_euclid(86_400));
    let rem = secs.rem_euclid(86_400);
    format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z",
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60
    )
}

#[tauri::command]
pub async fn file_asset(
    files: Vec<String>,
    category: Option<String>,
    name: Option<String>,
    source: Option<String>,
    licence: Option<String>,
    tags: Option<String>,
    note: Option<String>,
) -> Result<AssetRecord, String> {
    if files.is_empty() {
        return Err("NOTHING_TO_FILE: no output paths were supplied.".into());
    }
    let root = vault_root()?;

    let mut entries: Vec<(PathBuf, u64, String)> = Vec::new();
    for raw in &files {
        let path = PathBuf::from(raw.trim());
        if !path.is_file() {
            return Err(format!("file not found: {}", path.display()));
        }
        let bytes = tokio::fs::read(&path)
            .await
            .map_err(|e| format!("cannot read {}: {e}", path.display()))?;
        let sha = sha256_bytes(&bytes).iter().map(|b| format!("{b:02x}")).collect::<String>();
        entries.push((path, bytes.len() as u64, sha));
    }

    let category_dir = resolve_category(&root, category.as_deref().unwrap_or(""));
    let display_name = name
        .as_deref()
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| {
            entries[0]
                .0
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "asset".to_string())
        });
    let slug = slugify(&display_name);
    let tag_list: Vec<String> = tags
        .as_deref()
        .unwrap_or("")
        .split(',')
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .collect();
    let filed_at = now_iso();

    let records = load_ledger(&root);
    let shas: Vec<String> = entries.iter().map(|e| e.2.clone()).collect();
    if let Some(existing) = find_duplicate(&records, &shas) {
        // Same bytes, already filed. Say where, and change nothing.
        return Ok(AssetRecord {
            name: display_name,
            category: existing.category.clone(),
            folder: existing.folder.clone(),
            filed_at: existing.filed_at.clone(),
            source: source.unwrap_or_default(),
            licence: licence.unwrap_or_default(),
            tags: tag_list,
            note: format!("identical bytes already filed; nothing was copied"),
            files: existing.files.clone(),
            bytes_total: existing.bytes_total,
            duplicate_of: Some(existing.folder.clone()),
        });
    }

    // Never clobber: a collision becomes -2, -3, ...
    let mut folder = root.join(&category_dir).join(&slug);
    let mut suffix = 2;
    while folder.exists() {
        folder = root.join(&category_dir).join(format!("{slug}-{suffix}"));
        suffix += 1;
        if suffix > 99 {
            return Err("could not find a free folder name; file it by hand".into());
        }
    }
    tokio::fs::create_dir_all(&folder)
        .await
        .map_err(|e| format!("cannot create {}: {e}", folder.display()))?;

    let mut filed: Vec<FileEntry> = Vec::new();
    let mut bytes_total = 0u64;
    for (path, size, sha) in entries {
        let file_name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "file".to_string());
        let destination = folder.join(&file_name);
        tokio::fs::copy(&path, &destination)
            .await
            .map_err(|e| format!("cannot copy {file_name}: {e}"))?;
        bytes_total += size;
        filed.push(FileEntry {
            path: destination
                .strip_prefix(&root)
                .unwrap_or(&destination)
                .to_string_lossy()
                .to_string(),
            bytes: size,
            sha256: sha,
        });
    }

    // The vault keeps a SOURCE.txt beside every folder's files; keep the convention.
    let source_text = [
        format!("name: {display_name}"),
        format!("filed: {filed_at}"),
        format!("tier: {category_dir}"),
        format!("source: {}", source.as_deref().unwrap_or("Graphite Studio")),
        format!("licence: {}", licence.as_deref().unwrap_or("unspecified")),
        format!("tags: {}", tag_list.join(", ")),
        format!("note: {}", note.as_deref().unwrap_or("")),
        String::new(),
        format!("sha256 per file:"),
    ]
    .into_iter()
    .chain(filed.iter().map(|f| format!("  {}  {}", f.sha256, f.path)))
    .collect::<Vec<_>>()
    .join("\n");
    tokio::fs::write(folder.join("SOURCE.txt"), source_text)
        .await
        .map_err(|e| format!("cannot write SOURCE.txt: {e}"))?;

    let record = AssetRecord {
        name: display_name,
        category: category_dir,
        folder: folder
            .strip_prefix(&root)
            .unwrap_or(&folder)
            .to_string_lossy()
            .to_string(),
        filed_at,
        source: source.unwrap_or_default(),
        licence: licence.unwrap_or_default(),
        tags: tag_list,
        note: note.unwrap_or_default(),
        files: filed,
        bytes_total,
        duplicate_of: None,
    };

    // Append first, then rebuild the table: a crash between the two leaves an extra row in the
    // ledger (harmless) rather than a table claiming an asset that was never recorded.
    let line = serde_json::to_string(&record).map_err(|e| e.to_string())?;
    let mut ledger = tokio::fs::read_to_string(ledger_path(&root)).await.unwrap_or_default();
    if !ledger.is_empty() && !ledger.ends_with('\n') {
        ledger.push('\n');
    }
    ledger.push_str(&line);
    ledger.push('\n');
    let index_dir = root.join(INDEX_DIR);
    tokio::fs::create_dir_all(&index_dir)
        .await
        .map_err(|e| format!("cannot create index dir: {e}"))?;
    tokio::fs::write(ledger_path(&root), ledger)
        .await
        .map_err(|e| format!("cannot append to the ledger: {e}"))?;

    let all = load_ledger(&root);
    tokio::fs::write(index_dir.join(TABLE_FILE), render_table(&all))
        .await
        .map_err(|e| format!("cannot rewrite the table: {e}"))?;

    Ok(record)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn iso_dates_are_real_dates() {
        // 2026-12-27T00:00:00Z
        let (y, m, d) = civil_from_days(20_814);
        assert_eq!((y, m, d), (2026, 12, 27));
        let stamp = now_iso();
        assert_eq!(stamp.len(), 20, "got {stamp}");
        assert!(stamp.ends_with('Z'));
        assert!(stamp.starts_with("20"), "got {stamp}");
    }

    #[test]
    fn slugs_are_lowercase_and_collapse_separators() {
        assert_eq!(slugify("Oak LOD Pack"), "oak-lod-pack");
        assert_eq!(slugify("  ::weird__name::  "), "weird-name");
        assert_eq!(slugify(""), "asset");
        assert_eq!(slugify("!!!")["asset".len()..], *"");
        assert!(slugify(&"a".repeat(100)).len() <= 64);
    }

    fn scratch_vault(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("graphite-vault-{tag}-{}", std::process::id()));
        for name in ["00_INDEX", "07_AI_Generated", "08_Unsorted_Inbox"] {
            std::fs::create_dir_all(dir.join(name)).unwrap();
        }
        dir
    }

    #[test]
    fn category_resolution_matches_prefix_name_and_falls_back_to_inbox() {
        let root = scratch_vault("cat");
        assert_eq!(resolve_category(&root, "07"), "07_AI_Generated");
        assert_eq!(resolve_category(&root, "07_AI_Generated"), "07_AI_Generated");
        assert_eq!(resolve_category(&root, "ai generated"), "07_AI_Generated");
        assert_eq!(resolve_category(&root, ""), "08_Unsorted_Inbox");
        // An unknown category must not invent a folder.
        assert_eq!(resolve_category(&root, "99_nonsense"), "08_Unsorted_Inbox");
        std::fs::remove_dir_all(&root).ok();
    }

    #[test]
    fn ledger_survives_a_corrupt_line() {
        let root = scratch_vault("ledger");
        let path = ledger_path(&root);
        std::fs::write(
            &path,
            "{\"name\":\"good\",\"category\":\"07_AI_Generated\",\"folder\":\"07_AI_Generated/good\",\"filed_at\":\"1\",\"source\":\"\",\"licence\":\"\",\"tags\":[],\"note\":\"\",\"files\":[],\"bytes_total\":0,\"duplicate_of\":null}\n{ this is not json\n",
        )
        .unwrap();
        let records = load_ledger(&root);
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].name, "good");
        std::fs::remove_dir_all(&root).ok();
    }

    #[test]
    fn table_lists_newest_first_and_says_how_many() {
        let mk = |name: &str, at: &str| AssetRecord {
            name: name.into(),
            category: "07_AI_Generated".into(),
            folder: format!("07_AI_Generated/{name}"),
            filed_at: at.into(),
            source: "OxyBrush".into(),
            licence: "own".into(),
            tags: vec![],
            note: String::new(),
            files: vec![],
            bytes_total: 2_097_152,
            duplicate_of: None,
        };
        let table = render_table(&[mk("older", "100"), mk("newer", "200")]);
        assert!(table.contains("2 asset(s) filed"));
        let newer = table.find("`newer`").unwrap();
        let older = table.find("`older`").unwrap();
        assert!(newer < older, "newest must come first");
        assert!(table.contains("2.0 MB"));
    }

    #[tokio::test]
    async fn filing_copies_dedupes_and_never_clobbers() {
        let root = scratch_vault("file");
        std::env::set_var("GRAPHITE_VAULT", &root);

        let source_dir = std::env::temp_dir().join(format!("graphite-src-{}", std::process::id()));
        std::fs::create_dir_all(&source_dir).unwrap();
        let mesh = source_dir.join("oak_lod0.glb");
        std::fs::write(&mesh, b"pretend glb bytes").unwrap();

        let first = file_asset(
            vec![mesh.to_string_lossy().to_string()],
            Some("07".into()),
            Some("Oak LOD".into()),
            Some("OxyBrush".into()),
            Some("own".into()),
            Some("tree, lod".into()),
            None,
        )
        .await
        .unwrap();
        assert_eq!(first.category, "07_AI_Generated");
        assert_eq!(first.folder, "07_AI_Generated/oak-lod");
        assert!(root.join(&first.folder).join("oak_lod0.glb").is_file());
        assert!(root.join(&first.folder).join("SOURCE.txt").is_file());
        assert_eq!(first.duplicate_of, None);

        // Same bytes again: duplicate, no second folder.
        let again = file_asset(
            vec![mesh.to_string_lossy().to_string()],
            Some("07".into()),
            Some("Oak LOD".into()),
            None,
            None,
            None,
            None,
        )
        .await
        .unwrap();
        assert!(again.duplicate_of.is_some());
        assert_eq!(again.folder, "07_AI_Generated/oak-lod");

        // Different bytes, same name: a new suffixed folder, original untouched.
        let other = source_dir.join("oak_lod1.glb");
        std::fs::write(&other, b"different bytes").unwrap();
        let second = file_asset(
            vec![other.to_string_lossy().to_string()],
            Some("07".into()),
            Some("Oak LOD".into()),
            None,
            None,
            None,
            None,
        )
        .await
        .unwrap();
        assert_eq!(second.folder, "07_AI_Generated/oak-lod-2");

        let ledger = load_ledger(&root);
        assert_eq!(ledger.len(), 2, "duplicates must not be recorded twice");
        assert!(root.join("00_INDEX/ASSETS.md").is_file());

        std::env::remove_var("GRAPHITE_VAULT");
        std::fs::remove_dir_all(&root).ok();
        std::fs::remove_dir_all(&source_dir).ok();
    }
}

#[cfg(test)]
mod vault_live {
    use super::*;

    /// Files the generated oak LOD set into the REAL vault. Ignored by default because it
    /// writes to /mnt/y; run deliberately with `cargo test --lib -- --ignored vault_live`.
    #[tokio::test]
    #[ignore = "writes to the real asset vault"]
    async fn files_a_real_asset_and_records_it() {
        let dir = std::path::Path::new("/home/notseeking/projects/treegen-studio/generated/lod");
        let mut files: Vec<String> = std::fs::read_dir(dir)
            .expect("lod dir")
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().map(|x| x == "glb").unwrap_or(false))
            .map(|p| p.to_string_lossy().to_string())
            .collect();
        files.sort();
        assert!(!files.is_empty(), "no LOD files to file");

        let record = file_asset(
            files,
            Some("08".into()),
            Some("Oak LOD Set (TreeGen)".into()),
            Some("TreeGen Studio + OxyBrush".into()),
            Some("unspecified - verify TreeGen licence before shipping".into()),
            Some("tree, vegetation, lod, oak".into()),
            Some("Sample oak exported from the TreeGen kit; four LOD levels, ~11k triangles each.".into()),
        )
        .await
        .unwrap();

        println!("FILED_FOLDER={}", record.folder);
        println!("FILED_TIER={}", record.category);
        println!("FILED_FILES={}", record.files.len());
        println!("FILED_DUPLICATE={:?}", record.duplicate_of);
        assert!(record.category.starts_with("08"));
        // Idempotent by design: the first run files, every later run reports the duplicate and
        // copies nothing. Asserting a fresh filing would make this test fail on its second run.
        match record.duplicate_of.as_deref() {
            Some(existing) => {
                println!("FILED_IDEMPOTENT=already at {existing}");
                assert!(existing.starts_with("08_Unsorted_Inbox/oak-lod-set"));
            }
            None => println!("FILED_IDEMPOTENT=false (first filing)"),
        }
    }
}
