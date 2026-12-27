//! Sculpt operations: the OxyBrush CLI, driven from a node.
//!
//! Different posture from the code sandbox on purpose. That module runs UNTRUSTED CODE, so it
//! gets a container with no network and no host mount. This one runs a TRUSTED local tool on
//! the user's own mesh files: the risk is a bad argument, not hostile input. So the discipline
//! here is argument allowlisting plus verification of the result, not isolation.
//!
//! The verification matters: `decimate --keep 50` on the TreeGen oak returns 10,968 triangles
//! from 11,496 - a 4.6% cut, not 50% - because leaf cards resist collapsing. A node that
//! reports "wrote oak-dec.obj" would be lying by omission. Every op therefore measures the
//! triangle count before and after and reports whether anything actually changed.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::Instant;
use tokio::process::Command;

const OP_TIMEOUT_S: u64 = 300;

#[derive(Serialize, Debug)]
pub struct SculptOpResult {
    pub op: String,
    pub input: String,
    pub outputs: Vec<String>,
    pub input_triangles: Option<u64>,
    pub output_triangles: Option<u64>,
    /// False when the triangle count did not move: the op succeeded and did nothing.
    pub changed: bool,
    /// Actual reduction achieved, so a 4.6% cut cannot masquerade as the 50% that was asked for.
    pub effective_reduction_pct: Option<f64>,
    /// True when the achieved cut is less than half the requested cut. The op ran; the mesh
    /// resisted. Leaf cards behave like this and the writer must see it.
    pub shortfall: bool,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: u64,
    pub tool: String,
}

/// Where the OxyBrush CLI might be. `GRAPHITE_OXYBRUSH` wins so packaging can point at a sidecar.
fn find_cli() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("GRAPHITE_OXYBRUSH") {
        let path = PathBuf::from(explicit);
        if path.is_file() {
            return Some(path);
        }
    }
    let candidates = [
        "/home/notseeking/.local/bin/oxybrush-cli",
        "/usr/local/bin/oxybrush-cli",
        "/usr/bin/oxybrush-cli",
        "/opt/oxybrush/oxybrush-cli",
    ];
    if let Some(found) = candidates.iter().map(PathBuf::from).find(|p| p.is_file()) {
        return Some(found);
    }
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path)
        .map(|dir| dir.join("oxybrush-cli"))
        .find(|p| p.is_file())
}

/// First number that appears before the word "triangles".
pub fn parse_triangles(text: &str) -> Option<u64> {
    let idx = text.find(" triangles")?;
    let before = &text[..idx];
    let token = before
        .rsplit(|c: char| !c.is_ascii_digit() && c != ',')
        .next()?
        .replace(',', "");
    token.parse::<u64>().ok()
}

pub struct SculptParams {
    pub resolution: Option<u32>,
    pub adaptivity: Option<u32>,
    pub keep: Option<u32>,
    pub triangles: Option<u64>,
    pub levels: Option<u32>,
    pub format: Option<String>,
    pub by: Option<String>,
    pub preserve_volume: bool,
}

impl Default for SculptParams {
    fn default() -> Self {
        Self {
            resolution: None,
            adaptivity: None,
            keep: None,
            triangles: None,
            levels: None,
            format: None,
            by: None,
            preserve_volume: false,
        }
    }
}

/// Argument list for one op. Every flag is written here; nothing is passed through from the UI
/// verbatim, so a node cannot smuggle `--help` into `--output` or invent a flag.
pub fn build_args(
    op: &str,
    input: &Path,
    output: Option<&Path>,
    params: &SculptParams,
) -> Result<Vec<String>, String> {
    let s = |p: &Path| p.to_string_lossy().to_string();
    let mut args: Vec<String> = Vec::new();

    match op {
        "info" => {
            args.push("info".into());
            args.push(s(input));
        }
        "convert" => {
            let out = output.ok_or("convert needs an output path")?;
            args.push("convert".into());
            args.push(s(input));
            args.push(s(out));
        }
        "remesh" => {
            let out = output.ok_or("remesh needs an output path")?;
            args.push("remesh".into());
            args.push(s(input));
            args.push(s(out));
            if let Some(res) = params.resolution {
                args.push("--resolution".into());
                args.push(res.clamp(8, 1024).to_string());
            }
            if let Some(adapt) = params.adaptivity {
                args.push("--adaptivity".into());
                args.push(adapt.clamp(0, 100).to_string());
            }
            if params.preserve_volume {
                args.push("--preserve-volume".into());
            }
        }
        "decimate" => {
            let out = output.ok_or("decimate needs an output path")?;
            args.push("decimate".into());
            args.push(s(input));
            args.push(s(out));
            // Exactly one target, and `--triangles` wins when both are supplied so the result
            // is predictable instead of depending on flag order inside the tool.
            match (params.triangles, params.keep) {
                (Some(tris), _) => {
                    args.push("--triangles".into());
                    args.push(tris.max(1).to_string());
                }
                (None, Some(keep)) => {
                    args.push("--keep".into());
                    args.push(keep.clamp(1, 100).to_string());
                }
                (None, None) => return Err("decimate needs --keep (percent) or --triangles (count)".into()),
            }
        }
        "lod" => {
            let prefix = output.ok_or("lod needs an output prefix, e.g. out/oak")?;
            args.push("lod".into());
            args.push(s(input));
            args.push(s(prefix));
            args.push("--levels".into());
            args.push(params.levels.unwrap_or(3).clamp(1, 8).to_string());
            if let Some(fmt) = params.format.as_deref() {
                let clean = fmt.trim_start_matches('.').to_ascii_lowercase();
                if !["glb", "gltf", "obj", "ply"].contains(&clean.as_str()) {
                    return Err(format!("format '{fmt}' is not allowed. Use glb, gltf, obj or ply."));
                }
                args.push("--format".into());
                args.push(clean);
            }
        }
        "split" => {
            let dir = output.ok_or("split needs an output folder")?;
            args.push("split".into());
            args.push(s(input));
            args.push(s(dir));
            args.push("--by".into());
            args.push(match params.by.as_deref() {
                Some("parts") => "parts".into(),
                _ => "groups".into(),
            });
            if let Some(fmt) = params.format.as_deref() {
                let clean = fmt.trim_start_matches('.').to_ascii_lowercase();
                if !["glb", "gltf", "obj", "ply"].contains(&clean.as_str()) {
                    return Err(format!("format '{fmt}' is not allowed. Use glb, gltf, obj or ply."));
                }
                args.push("--format".into());
                args.push(clean);
            }
        }
        other => {
            return Err(format!(
                "op '{other}' is not supported. Allowed: info, convert, remesh, decimate, lod, split."
            ))
        }
    }
    Ok(args)
}

async fn measure(cli: &Path, file: &Path) -> Option<u64> {
    let out = Command::new(cli)
        .args(["info", &file.to_string_lossy()])
        .output()
        .await
        .ok()?;
    let text = String::from_utf8_lossy(&out.stdout);
    parse_triangles(&text)
}

/// Files an op produced: a single file, or every sibling sharing a prefix / written to a dir.
async fn collect_outputs(op: &str, output: &Path) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    if op == "lod" || op == "split" {
        let dir = output.parent().unwrap_or(Path::new("."));
        let prefix = output.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        if let Ok(mut entries) = tokio::fs::read_dir(dir).await {
            while let Ok(Some(entry)) = entries.next_entry().await {
                let name = entry.file_name().to_string_lossy().to_string();
                let matches = if op == "split" { entry.path().is_dir() } else { name.starts_with(&prefix) };
                if matches {
                    found.push(entry.path().to_string_lossy().to_string());
                }
            }
        }
    } else if tokio::fs::metadata(output).await.is_ok() {
        found.push(output.to_string_lossy().to_string());
    }
    found.sort();
    found
}

#[tauri::command]
pub async fn run_sculpt_op(
    op: String,
    input: String,
    output: Option<String>,
    resolution: Option<u32>,
    adaptivity: Option<u32>,
    keep: Option<u32>,
    triangles: Option<u64>,
    levels: Option<u32>,
    format: Option<String>,
    by: Option<String>,
    preserve_volume: Option<bool>,
) -> Result<SculptOpResult, String> {
    let input_path = PathBuf::from(input.trim());
    if !input_path.is_file() {
        return Err(format!("input mesh not found: {}", input_path.display()));
    }

    let cli = find_cli().ok_or_else(|| {
        "NO_SCULPT_TOOL: oxybrush-cli was not found. Install OxyBrush, or set GRAPHITE_OXYBRUSH to the binary."
            .to_string()
    })?;

    let output_path = output.as_ref().map(|o| PathBuf::from(o.trim()));
    let params = SculptParams {
        resolution,
        adaptivity,
        keep,
        triangles,
        levels,
        format,
        by,
        preserve_volume: preserve_volume.unwrap_or(false),
    };
    let args = build_args(&op, &input_path, output_path.as_deref(), &params)?;

    // Measure before: this is what makes a silent no-op visible.
    let input_triangles = measure(&cli, &input_path).await;
    let started = Instant::now();

    let out = tokio::time::timeout(
        std::time::Duration::from_secs(OP_TIMEOUT_S),
        Command::new(&cli).args(&args).output(),
    )
    .await
    .map_err(|_| format!("{op} timed out after {OP_TIMEOUT_S}s"))?
    .map_err(|e| format!("could not start oxybrush-cli at {}: {e}", cli.display()))?;

    let duration_ms = started.elapsed().as_millis() as u64;
    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).to_string();
    if !out.status.success() {
        return Err(format!(
            "oxybrush-cli {op} exited with {}: {}",
            out.status.code().unwrap_or(-1),
            if stderr.trim().is_empty() { stdout.trim() } else { stderr.trim() }
        ));
    }

    let outputs = match output_path.as_deref() {
        Some(p) => collect_outputs(&op, p).await,
        None => Vec::new(),
    };

    let output_triangles = match outputs.len() {
        1 => measure(&cli, Path::new(&outputs[0])).await,
        _ => None,
    };

    let changed = match (input_triangles, output_triangles) {
        (Some(a), Some(b)) => a != b,
        // Nothing to compare (info, convert, multi-file output): do not claim a change.
        _ => op == "info" || op == "convert",
    };

    let effective_reduction_pct = match (input_triangles, output_triangles) {
        (Some(a), Some(b)) if a > 0 => Some(((a as f64 - b as f64) / a as f64) * 100.0),
        _ => None,
    };
    // Half the requested cut is the threshold: decimating 50% and getting 25% is a different
    // outcome from asking 50% and getting 50%, and only one of them is what the user wanted.
    let shortfall = match (params.keep, effective_reduction_pct) {
        (Some(keep), Some(actual)) => actual < (keep as f64) * 0.5,
        _ => false,
    };

    Ok(SculptOpResult {
        op,
        input: input_path.to_string_lossy().to_string(),
        outputs,
        input_triangles,
        output_triangles,
        changed,
        effective_reduction_pct,
        shortfall,
        stdout: stdout.trim().to_string(),
        stderr: stderr.trim().to_string(),
        duration_ms,
        tool: format!("oxybrush-cli @ {}", cli.display()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(s: &str) -> PathBuf {
        PathBuf::from(s)
    }

    #[test]
    fn parses_triangle_counts_from_info_output() {
        let text = "generated/oak.obj: 1 piece(s)\n  oak: 11496 triangles, 20969 vertices, size 11.9 x 9.8 x 11.0";
        assert_eq!(parse_triangles(text), Some(11496));
        let with_commas = "thing: 290,522 triangles";
        assert_eq!(parse_triangles(with_commas), Some(290522));
        assert_eq!(parse_triangles("no count here"), None);
    }

    #[test]
    fn unknown_ops_and_bad_formats_are_refused() {
        let params = SculptParams::default();
        assert!(build_args("sculpt", &p("a.obj"), Some(&p("b.obj")), &params).is_err());
        let params = SculptParams { format: Some("exe".into()), levels: Some(3), ..Default::default() };
        assert!(build_args("lod", &p("a.obj"), Some(&p("out/oak")), &params).is_err());
    }

    #[test]
    fn decimate_needs_a_target_and_prefers_triangles() {
        let none = SculptParams::default();
        assert!(build_args("decimate", &p("a.obj"), Some(&p("b.obj")), &none).is_err());

        let keep = SculptParams { keep: Some(50), ..Default::default() };
        let args = build_args("decimate", &p("a.obj"), Some(&p("b.obj")), &keep).unwrap();
        let at = args.iter().position(|a| a == "--keep").unwrap();
        assert_eq!(args[at + 1], "50");

        let both = SculptParams { keep: Some(50), triangles: Some(2000), ..Default::default() };
        let args = build_args("decimate", &p("a.obj"), Some(&p("b.obj")), &both).unwrap();
        assert!(args.contains(&"--triangles".to_string()));
        assert!(!args.contains(&"--keep".to_string()));
    }

    #[test]
    fn numeric_params_are_clamped_not_trusted() {
        let params = SculptParams { resolution: Some(99_999), keep: Some(0), ..Default::default() };
        let args = build_args("remesh", &p("a.obj"), Some(&p("b.obj")), &params).unwrap();
        let at = args.iter().position(|a| a == "--resolution").unwrap();
        assert_eq!(args[at + 1], "1024");

        let args = build_args("decimate", &p("a.obj"), Some(&p("b.obj")), &params).unwrap();
        let at = args.iter().position(|a| a == "--keep").unwrap();
        assert_eq!(args[at + 1], "1");
    }

    #[test]
    fn lod_defaults_to_three_levels_and_strips_the_dot() {
        let params = SculptParams { format: Some(".GLB".into()), ..Default::default() };
        let args = build_args("lod", &p("a.obj"), Some(&p("out/oak")), &params).unwrap();
        let levels = args.iter().position(|a| a == "--levels").unwrap();
        assert_eq!(args[levels + 1], "3");
        let fmt = args.iter().position(|a| a == "--format").unwrap();
        assert_eq!(args[fmt + 1], "glb");
    }

    #[test]
    fn info_takes_no_output() {
        let args = build_args("info", &p("a.obj"), None, &SculptParams::default()).unwrap();
        assert_eq!(args, vec!["info", "a.obj"]);
    }
}

#[cfg(test)]
mod sculpt_live {
    use super::*;

    fn sample() -> String {
        "/home/notseeking/projects/treegen-studio/generated/oak.obj".to_string()
    }

    #[tokio::test]
    #[ignore = "needs oxybrush-cli and the exported oak mesh"]
    async fn info_measures_the_input() {
        let r = run_sculpt_op(
            "info".into(), sample(), None, None, None, None, None, None, None, None, None,
        )
        .await
        .unwrap();
        assert!(r.input_triangles.unwrap_or(0) > 1000, "got {:?}", r.input_triangles);
        assert!(r.changed);
    }

    #[tokio::test]
    #[ignore = "needs oxybrush-cli and the exported oak mesh"]
    async fn decimate_halves_a_remeshed_solid_and_reports_both_counts() {
        let dir = std::env::temp_dir();
        let remeshed = dir.join("graphite-rem.obj");
        let cut = dir.join("graphite-cut.obj");
        run_sculpt_op(
            "remesh".into(), sample(), Some(remeshed.to_string_lossy().to_string()),
            Some(96), None, None, None, None, None, None, None,
        )
        .await
        .unwrap();
        let r = run_sculpt_op(
            "decimate".into(), remeshed.to_string_lossy().to_string(),
            Some(cut.to_string_lossy().to_string()),
            None, None, Some(50), None, None, None, None, None,
        )
        .await
        .unwrap();
        let before = r.input_triangles.unwrap();
        let after = r.output_triangles.unwrap();
        assert!(before > 100_000, "remesh gave {before}");
        assert!(after < before / 2 + before / 10, "expected ~50%: {before} -> {after}");
        assert!(r.changed);
    }

    #[tokio::test]
    #[ignore = "needs oxybrush-cli and the exported oak mesh"]
    async fn a_leaf_card_mesh_reports_no_change_instead_of_claiming_success() {
        // The documented failure: decimate on the raw tree barely moves because leaf cards
        // resist collapsing. The node must say so, not print "wrote file" and move on.
        let out = std::env::temp_dir().join("graphite-oak-dec.obj");
        let r = run_sculpt_op(
            "decimate".into(), sample(), Some(out.to_string_lossy().to_string()),
            None, None, Some(50), None, None, None, None, None,
        )
        .await
        .unwrap();
        let reduction = r.effective_reduction_pct.unwrap();
        assert!(
            reduction < 10.0,
            "expected a token cut on leaf cards, got {reduction:.1}% ({:?} -> {:?})",
            r.input_triangles,
            r.output_triangles
        );
        assert!(r.shortfall, "a 50% request that achieved {}% must be flagged", reduction);
    }

    #[tokio::test]
    #[ignore = "needs oxybrush-cli"]
    async fn a_missing_mesh_is_refused_before_spawning() {
        let err = run_sculpt_op(
            "info".into(), "/nope/missing.obj".into(), None, None, None, None, None, None, None, None, None,
        )
        .await
        .unwrap_err();
        assert!(err.contains("not found"));
    }
}
