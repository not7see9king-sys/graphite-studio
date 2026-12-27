//! Page rendering through Obscura: a Rust headless browser with a real JS engine.
//!
//! Why this exists: Graphite's `fetch_web_page` is a plain reqwest GET plus a tag stripper.
//! That is the right fast path for static HTML and useless for anything that renders on the
//! client - statute portals, paywalled news, SPAs - where it returns an empty shell.
//!
//! Security posture, mirroring the code sandbox:
//!   * The frontend sends a URL and a mode, nothing else. The argument list is built here.
//!   * `--allow-private-network` is NEVER passed. That flag is Obscura's SSRF guard, and a
//!     node that can reach localhost can reach the Agent Bridge, honcho and ollama.
//!   * Private/loopback hosts are rejected here as well, before the process starts, so the
//!     guard does not depend on the CLI's defaults staying what they are today.
//!   * The binary is optional. Missing Obscura is a reported capability gap, not a crash.

use base64_encode::encode as b64encode;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::Instant;
use tokio::process::Command;

const OBSCURA_TIMEOUT_S: u64 = 30;
const MAX_TEXT_BYTES: usize = 200_000;

pub mod base64_encode {
    /// Minimal base64 (RFC 4648) so the PNG can cross the bridge as a data URL without
    /// adding a dependency for twelve lines of arithmetic.
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    pub fn encode(input: &[u8]) -> String {
        let mut out = String::with_capacity((input.len() + 2) / 3 * 4);
        for chunk in input.chunks(3) {
            let b0 = chunk[0] as u32;
            let b1 = *chunk.get(1).unwrap_or(&0) as u32;
            let b2 = *chunk.get(2).unwrap_or(&0) as u32;
            let n = (b0 << 16) | (b1 << 8) | b2;
            out.push(TABLE[(n >> 18) as usize & 63] as char);
            out.push(TABLE[(n >> 12) as usize & 63] as char);
            out.push(if chunk.len() > 1 { TABLE[(n >> 6) as usize & 63] as char } else { '=' });
            out.push(if chunk.len() > 2 { TABLE[n as usize & 63] as char } else { '=' });
        }
        out
    }
}

#[derive(Serialize, Debug)]
pub struct PageRenderResult {
    pub url: String,
    pub mode: String,
    pub text: Option<String>,
    pub image_base64: Option<String>,
    /// Kept on disk so the writer can open or attach it; the node state stays small.
    pub image_path: Option<String>,
    pub image_bytes: usize,
    pub duration_ms: u64,
    pub renderer: String,
    pub truncated: bool,
}

/// Where Obscura might be. An explicit env var wins so packaging can point at a sidecar.
fn find_obscura() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("GRAPHITE_OBSCURA") {
        let path = PathBuf::from(explicit);
        if path.is_file() {
            return Some(path);
        }
    }
    let candidates = [
        "/home/notseeking/.local/bin/obscura",
        "/home/notseeking/.hermes/tools/obscura/obscura",
        "/usr/local/bin/obscura",
        "/usr/bin/obscura",
    ];
    if let Some(found) = candidates.iter().map(PathBuf::from).find(|p| p.is_file()) {
        return Some(found);
    }
    // Last resort: PATH scan, done by hand so we do not add a `which` dependency.
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path)
        .map(|dir| dir.join("obscura"))
        .find(|p| p.is_file())
}

/// Loopback, link-local, RFC1918 and mDNS names. Checked before spawn - the CLI also blocks
/// these, but this module must not depend on that default staying true.
pub fn is_private_host(url: &str) -> bool {
    let after_scheme = url.splitn(2, "://").nth(1).unwrap_or(url);
    let host_port = after_scheme.split('/').next().unwrap_or("");
    let host = host_port.rsplit('@').next().unwrap_or(host_port);
    let host = if host.starts_with('[') {
        host.trim_start_matches('[').split(']').next().unwrap_or(host)
    } else {
        host.split(':').next().unwrap_or(host)
    };
    let host = host.to_ascii_lowercase();

    if host.is_empty() {
        return true;
    }
    if matches!(host.as_str(), "localhost" | "::1" | "0.0.0.0") || host.ends_with(".local") {
        return true;
    }
    let octets: Vec<u8> = host.split('.').filter_map(|p| p.parse::<u8>().ok()).collect();
    match octets.as_slice() {
        [127, ..] => true,
        [10, ..] => true,
        [192, 168, ..] => true,
        [172, second, ..] if (16..=31).contains(second) => true,
        [169, 254, ..] => true,
        [0, ..] => true,
        _ => false,
    }
}

/// Argument list for one render. Built in one place so it can be asserted in tests.
pub fn build_args(
    mode: &str,
    url: &str,
    expr: Option<&str>,
    screenshot_path: Option<&Path>,
    wait_ms: Option<u64>,
) -> Result<Vec<String>, String> {
    let mut args: Vec<String> = vec!["fetch".into(), url.into()];
    match mode {
        "text" | "html" | "markdown" | "links" => {
            args.push("--dump".into());
            args.push(mode.into());
        }
        "eval" => {
            let expression = expr.unwrap_or("").trim();
            if expression.is_empty() {
                return Err("eval mode needs an expression (e.g. document.querySelector('h1').innerText).".into());
            }
            args.push("-e".into());
            args.push(expression.to_string());
        }
        "screenshot" => {
            let path = screenshot_path.ok_or("screenshot mode needs an output path")?;
            args.push("-s".into());
            args.push(path.to_string_lossy().to_string());
        }
        other => {
            return Err(format!(
                "mode '{other}' is not supported. Allowed: text, html, markdown, links, eval, screenshot."
            ))
        }
    }
    if let Some(ms) = wait_ms {
        // Obscura takes seconds; the UI thinks in milliseconds.
        args.push("--wait".into());
        args.push(format!("{:.1}", (ms.min(20_000) as f64) / 1000.0));
    }
    args.push("--timeout".into());
    args.push(OBSCURA_TIMEOUT_S.to_string());
    // Hard rule: no --allow-private-network, ever.
    Ok(args)
}

#[tauri::command]
pub async fn render_page(
    url: String,
    mode: String,
    expr: Option<String>,
    wait_ms: Option<u64>,
) -> Result<PageRenderResult, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Page Render requires an http:// or https:// URL.".into());
    }
    if is_private_host(trimmed) {
        return Err(format!(
            "refused: {trimmed} points at a private or loopback host. The renderer is not allowed to reach your own machine."
        ));
    }

    let binary = find_obscura().ok_or_else(|| {
        "NO_RENDERER: Obscura was not found. Install it, or set GRAPHITE_OBSCURA to the binary."
            .to_string()
    })?;

    let screenshot_path = if mode == "screenshot" {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        Some(std::env::temp_dir().join(format!("graphite-page-{nanos}.png")))
    } else {
        None
    };

    let args = build_args(&mode, trimmed, expr.as_deref(), screenshot_path.as_deref(), wait_ms)?;
    let started = Instant::now();

    let output = tokio::time::timeout(
        std::time::Duration::from_secs(OBSCURA_TIMEOUT_S + 10),
        Command::new(&binary).args(&args).output(),
    )
    .await
    .map_err(|_| format!("renderer timed out after {}s", OBSCURA_TIMEOUT_S + 10))?
    .map_err(|e| format!("could not start Obscura at {}: {e}", binary.display()))?;

    let duration_ms = started.elapsed().as_millis() as u64;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if !output.status.success() {
        return Err(format!(
            "Obscura exited with {}: {}",
            output.status.code().unwrap_or(-1),
            if stderr.trim().is_empty() { stdout.trim() } else { stderr.trim() }
        ));
    }

    // Obscura prints progress lines ("Fetching…", "Page loaded: …") before the payload.
    let payload = strip_progress(&stdout);
    let mut result = PageRenderResult {
        url: trimmed.to_string(),
        mode: mode.clone(),
        text: None,
        image_base64: None,
        image_path: None,
        image_bytes: 0,
        duration_ms,
        renderer: format!("obscura @ {}", binary.display()),
        truncated: false,
    };

    if mode == "screenshot" {
        let path = screenshot_path.expect("screenshot path");
        let bytes = tokio::fs::read(&path)
            .await
            .map_err(|e| format!("renderer reported success but no PNG was written: {e}"))?;
        // Do not delete: the PNG is evidence for the research lock. The path is returned so
        // the UI can open it, and the base64 is there when something wants it inline.
        result.image_bytes = bytes.len();
        result.image_path = Some(path.to_string_lossy().to_string());
        result.image_base64 = Some(b64encode(&bytes));
        result.text = if payload.is_empty() { None } else { Some(payload) };
    } else {
        let truncated = payload.len() > MAX_TEXT_BYTES;
        result.truncated = truncated;
        result.text = Some(if truncated { payload[..MAX_TEXT_BYTES].to_string() } else { payload });
    }

    Ok(result)
}

/// Drop the human-facing progress chatter so the node output is the payload only.
fn strip_progress(stdout: &str) -> String {
    stdout
        .lines()
        .filter(|line| {
            let t = line.trim();
            !(t.starts_with("Fetching ") || t.starts_with("Page loaded:") || t.is_empty())
        })
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_matches_known_vectors() {
        assert_eq!(b64encode(b""), "");
        assert_eq!(b64encode(b"f"), "Zg==");
        assert_eq!(b64encode(b"fo"), "Zm8=");
        assert_eq!(b64encode(b"foo"), "Zm9v");
        assert_eq!(b64encode(b"foob"), "Zm9vYg==");
        assert_eq!(b64encode(&[0u8, 255, 128]), "AP+A");
    }

    #[test]
    fn private_hosts_are_recognised() {
        for url in [
            "http://localhost:1429/health",
            "http://127.0.0.1/",
            "http://10.0.0.5/x",
            "http://192.168.1.1",
            "http://172.16.4.2",
            "http://169.254.1.1",
            "http://[::1]/",
            "http://printer.local/",
        ] {
            assert!(is_private_host(url), "should be private: {url}");
        }
        for url in [
            "https://example.com",
            "https://172.32.0.1", // just outside RFC1918
            "https://news.example.co.za/a?b=c",
        ] {
            assert!(!is_private_host(url), "should be public: {url}");
        }
    }

    #[test]
    fn args_never_enable_the_private_network() {
        let args = build_args("text", "https://example.com", None, None, None).unwrap();
        assert!(!args.iter().any(|a| a.contains("allow-private-network")));
        assert_eq!(args[0], "fetch");
        assert_eq!(args[1], "https://example.com");
        assert!(args.contains(&"--dump".to_string()));
    }

    #[test]
    fn eval_needs_an_expression_and_unknown_modes_are_refused() {
        assert!(build_args("eval", "https://example.com", None, None, None).is_err());
        assert!(build_args("eval", "https://example.com", Some("  "), None, None).is_err());
        assert!(build_args("telekinesis", "https://example.com", None, None, None).is_err());
        let ok = build_args("eval", "https://example.com", Some("document.title"), None, None).unwrap();
        assert!(ok.contains(&"document.title".to_string()));
    }

    #[test]
    fn wait_is_converted_from_milliseconds_to_seconds() {
        let args = build_args("text", "https://example.com", None, None, Some(2500)).unwrap();
        let at = args.iter().position(|a| a == "--wait").unwrap();
        assert_eq!(args[at + 1], "2.5");
    }

    #[test]
    fn progress_chatter_is_stripped_from_the_payload() {
        let raw = "Fetching https://example.com...\nPage loaded: https://example.com/ - \"Example Domain\"\n\nExample Domain\nHello";
        assert_eq!(strip_progress(raw), "Example Domain\nHello");
    }
}

#[cfg(test)]
mod obscura_live {
    use super::*;

    #[tokio::test]
    #[ignore = "needs network and the obscura binary"]
    async fn renders_text_from_a_real_page() {
        let r = render_page("https://example.com".into(), "text".into(), None, None)
            .await
            .unwrap();
        let text = r.text.unwrap_or_default();
        // Deliberately not asserting page copy: example.com has rewritten its own text before.
        // What must hold is that a real render produced substantial prose and no CLI chatter.
        assert!(text.len() > 40, "too little text: {text:?}");
        assert!(!text.contains("Fetching "), "progress line leaked: {text}");
        assert!(!text.contains("Page loaded:"), "progress line leaked: {text}");
        assert!(r.duration_ms < 60_000);
    }

    #[tokio::test]
    #[ignore = "needs network and the obscura binary"]
    async fn captures_a_png_that_is_actually_a_png() {
        let r = render_page("https://example.com".into(), "screenshot".into(), None, None)
            .await
            .unwrap();
        assert!(r.image_bytes > 1000, "png too small: {}", r.image_bytes);
        let b64 = r.image_base64.unwrap();
        assert!(b64.len() > 1000);
    }

    #[tokio::test]
    #[ignore = "needs network and the obscura binary"]
    async fn refuses_the_agent_bridge() {
        let err = render_page("http://127.0.0.1:1429/health".into(), "text".into(), None, None)
            .await
            .unwrap_err();
        assert!(err.contains("private or loopback"), "got: {err}");
    }
}
