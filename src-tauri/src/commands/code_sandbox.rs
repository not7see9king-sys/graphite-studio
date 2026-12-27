//! Code sandbox: run user code inside a throwaway container.
//!
//! Security posture - this is the whole point of the module:
//!
//!   * The FRONTEND CANNOT CHOOSE THE IMAGE OR THE DOCKER FLAGS. It sends a language and a
//!     string; the mapping language -> image + argv lives here. A compromised or buggy UI
//!     cannot ask for `--privileged`, a host bind mount, or an arbitrary image.
//!   * No network (`--network none`), read-only root, 512 MB, 1 CPU, 128 pids, unprivileged
//!     uid, and a hard wall clock. Code arrives on STDIN, so there is no host directory
//!     mounted into the container at all - nothing to escape to.
//!   * Timeout is enforced by killing the named container, then removing it, so a runaway
//!     process cannot outlive the request.

use serde::Serialize;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

const MAX_CODE_BYTES: usize = 200_000;
const DEFAULT_TIMEOUT_MS: u64 = 10_000;
const MAX_TIMEOUT_MS: u64 = 30_000;
const MEMORY_LIMIT: &str = "512m";

#[derive(Serialize, Debug)]
pub struct CodeRunResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
    pub duration_ms: u64,
    pub timed_out: bool,
    pub image: String,
    pub language: String,
}

/// language -> (image, argv). Anything not in this list is refused rather than improvised.
pub fn runtime_for(language: &str, code: &str) -> Result<(&'static str, Vec<String>), String> {
    let argv = |parts: &[&str]| parts.iter().map(|s| s.to_string()).collect::<Vec<_>>();

    match language {
        "javascript" => {
            // stdin defaults to CommonJS; ESM only if the code actually imports.
            let esm = code.lines().any(|line| {
                let t = line.trim_start();
                t.starts_with("import ") || t.starts_with("export ")
            });
            Ok((
                "node:22-alpine",
                if esm {
                    argv(&["node", "--input-type=module", "-"])
                } else {
                    argv(&["node", "-"])
                },
            ))
        }
        "typescript" => Ok(("node:22-alpine", argv(&["node", "--experimental-strip-types", "-"]))),
        "python" => Ok(("python:3.12-alpine", argv(&["python3", "-"]))),
        "shell" => Ok(("alpine:3.20", argv(&["sh", "-s"]))),
        other => Err(format!(
            "language '{other}' is not available in the sandbox. Allowed: javascript, typescript, python, shell."
        )),
    }
}

/// Docker flags, built in one place so they can be asserted in a test rather than trusted.
pub fn build_args(image: &str, argv: &[String], container_name: &str) -> Vec<String> {
    let mut args: Vec<String> = vec![
        "run".into(),
        "--rm".into(),
        "-i".into(),
        "--name".into(),
        container_name.into(),
        "--network".into(),
        "none".into(),
        "--memory".into(),
        MEMORY_LIMIT.into(),
        "--memory-swap".into(),
        MEMORY_LIMIT.into(),
        "--cpus".into(),
        "1".into(),
        "--pids-limit".into(),
        "128".into(),
        "--read-only".into(),
        "--tmpfs".into(),
        "/tmp:rw,size=64m,noexec,nosuid".into(),
        "--user".into(),
        "65534:65534".into(),
        "--cap-drop".into(),
        "ALL".into(),
        "--security-opt".into(),
        "no-new-privileges".into(),
        "-w".into(),
        "/tmp".into(),
        image.into(),
    ];
    args.extend(argv.iter().cloned());
    args
}

fn container_name() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("graphite-code-{}-{}", std::process::id(), nanos)
}

async fn kill_container(name: &str) {
    for action in ["kill", "rm"] {
        let _ = Command::new("docker")
            .arg(action)
            .arg("-f")
            .arg(name)
            .output()
            .await;
    }
}

#[tauri::command]
pub async fn run_code(
    language: String,
    code: String,
    timeout_ms: Option<u64>,
) -> Result<CodeRunResult, String> {
    if code.len() > MAX_CODE_BYTES {
        return Err(format!(
            "code is {} bytes; the sandbox accepts up to {MAX_CODE_BYTES}.",
            code.len()
        ));
    }
    if code.trim().is_empty() {
        return Err("nothing to run: the code box is empty.".into());
    }

    let (image, argv) = runtime_for(&language, &code)?;
    let timeout = Duration::from_millis(
        timeout_ms
            .unwrap_or(DEFAULT_TIMEOUT_MS)
            .clamp(1_000, MAX_TIMEOUT_MS),
    );
    let name = container_name();
    let args = build_args(image, &argv, &name);

    let started = Instant::now();
    let mut child = Command::new("docker")
        .args(&args)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("could not start docker: {e}. Is Docker running and are you in the docker group?"))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(code.as_bytes())
            .await
            .map_err(|e| format!("could not feed code to the sandbox: {e}"))?;
        // Closing stdin is what tells node/python/sh to run.
        drop(stdin);
    }

    let collected = tokio::time::timeout(timeout, child.wait_with_output()).await;
    let duration_ms = started.elapsed().as_millis() as u64;

    match collected {
        Ok(Ok(output)) => Ok(CodeRunResult {
            stdout: String::from_utf8_lossy(&output.stdout).to_string(),
            stderr: String::from_utf8_lossy(&output.stderr).to_string(),
            exit_code: output.status.code().unwrap_or(-1),
            duration_ms,
            timed_out: false,
            image: image.to_string(),
            language,
        }),
        Ok(Err(e)) => {
            kill_container(&name).await;
            Err(format!("sandbox failed to report: {e}"))
        }
        Err(_) => {
            kill_container(&name).await;
            Ok(CodeRunResult {
                stdout: String::new(),
                stderr: format!(
                    "timed out after {} ms; the container was killed.",
                    timeout.as_millis()
                ),
                exit_code: 124,
                duration_ms,
                timed_out: true,
                image: image.to_string(),
                language,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_languages_are_refused_not_improvised() {
        assert!(runtime_for("cobol", "x").is_err());
        assert!(runtime_for("node --privileged", "x").is_err());
    }

    #[test]
    fn picks_esm_only_when_the_code_imports() {
        let (_, argv) = runtime_for("javascript", "const x = 1;").unwrap();
        assert_eq!(argv, vec!["node", "-"]);
        let (_, argv) = runtime_for("javascript", "import fs from 'node:fs';").unwrap();
        assert!(argv.contains(&"--input-type=module".to_string()));
    }

    #[test]
    fn sandbox_flags_are_all_present() {
        let args = build_args("node:22-alpine", &["node".into(), "-".into()], "c1");
        for required in ["--network", "none", "--read-only", "--cap-drop", "ALL", "--user"] {
            assert!(args.contains(&required.to_string()), "missing {required}");
        }
        assert!(!args.contains(&"--privileged".to_string()));
        // No host path may ever be mounted.
        assert!(!args.iter().any(|a| a.contains(":/work") || a.starts_with("-v")));
    }

    #[test]
    fn argv_comes_after_the_image() {
        let args = build_args("node:22-alpine", &["node".into(), "-".into()], "c1");
        let image_at = args.iter().position(|a| a == "node:22-alpine").unwrap();
        assert_eq!(args[image_at + 1], "node");
        assert_eq!(args[image_at + 2], "-");
    }
}

#[cfg(test)]
mod sandbox_live {
    use super::*;

    // Real docker. Run with: cargo test --lib -- --ignored
    #[tokio::test]
    #[ignore = "needs docker, the docker group, and node:22-alpine pulled"]
    async fn runs_javascript_and_reports_exit() {
        let r = run_code(
            "javascript".into(),
            "console.log('sum', 2 + 2)".into(),
            Some(20_000),
        )
        .await
        .unwrap();
        assert_eq!(r.exit_code, 0, "stderr: {}", r.stderr);
        assert!(r.stdout.contains("sum 4"));
        assert!(r.image.contains("node:22-alpine"));
        assert!(!r.timed_out);
    }

    #[tokio::test]
    #[ignore = "needs docker"]
    async fn the_sandbox_has_no_network() {
        let code = "const net = require('net');\n\
                    const s = net.connect(80, '1.1.1.1');\n\
                    s.on('error', e => { console.log('net blocked:', e.code); process.exit(0); });\n\
                    setTimeout(() => { console.log('net reachable'); process.exit(0); }, 2000);";
        let r = run_code("javascript".into(), code.into(), Some(20_000)).await.unwrap();
        assert!(r.stdout.contains("net blocked"), "stdout: {}", r.stdout);
    }

    #[tokio::test]
    #[ignore = "needs docker"]
    async fn a_runaway_process_is_killed() {
        let r = run_code(
            "python".into(),
            "while True:\n    pass\n".into(),
            Some(1_500),
        )
        .await
        .unwrap();
        assert!(r.timed_out);
        assert_eq!(r.exit_code, 124);
    }

    #[tokio::test]
    #[ignore = "needs docker"]
    async fn a_hostile_language_is_refused_before_docker_runs() {
        let err = run_code("sh --privileged".into(), "echo hi".into(), None)
            .await
            .unwrap_err();
        assert!(err.contains("not available"));
    }
}
