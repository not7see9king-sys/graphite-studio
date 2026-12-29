use crate::commands::agent_bridge::AgentBridgeState;
use crate::commands::secrets::{load_secret_internal, set_secret};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use tauri::{AppHandle, State};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliAvailability {
    pub hermes: bool,
    pub claude: bool,
    pub codex: bool,
    pub opencode: bool,
    pub gh: bool,
    pub llama_server: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalEnvironmentInfo {
    pub ollama_models: Vec<String>,
    pub nous_models: Vec<String>,
    pub cli_available: CliAvailability,
    pub github_authenticated: bool,
    pub nous_authenticated: bool,
    pub hermes_memory_available: bool,
    pub agent_bridge_url: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HermesMemoryPayload {
    pub user_md: String,
    pub memory_md: String,
}

pub fn resolve_binary(name: &str) -> Option<PathBuf> {
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        for extra in [
            format!("{}/.local/bin/{}", home, name),
            format!("{}/.opencode/bin/{}", home, name),
            format!("/home/linuxbrew/.linuxbrew/bin/{}", name),
            format!("/usr/local/bin/{}", name),
            format!("/usr/bin/{}", name),
        ] {
            let p = PathBuf::from(extra);
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

fn hermes_memories_dir() -> Option<PathBuf> {
    let home = std::env::var("HOME").ok()?;
    let dir = PathBuf::from(home).join(".hermes").join("memories");
    if dir.exists() {
        Some(dir)
    } else {
        None
    }
}

fn collect_model_names(val: &Value, out: &mut Vec<String>, seen: &mut HashSet<String>) {
    match val {
        Value::Object(map) => {
            for key in ["modelName", "model_name", "id"] {
                if let Some(s) = map.get(key).and_then(|v| v.as_str()) {
                    let trimmed = s.trim();
                    if !trimmed.is_empty() && !trimmed.contains(' ') && seen.insert(trimmed.to_string()) {
                        out.push(trimmed.to_string());
                    }
                }
            }
            for v in map.values() {
                collect_model_names(v, out, seen);
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_model_names(item, out, seen);
            }
        }
        _ => {}
    }
}

pub(crate) fn sha256_bytes(data: &[u8]) -> [u8; 32] {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    let bit_len = (data.len() as u64) * 8;
    let mut msg = data.to_vec();
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = [0u8; 32];
    for (i, word) in h.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn base64url_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::with_capacity((input.len() * 4).div_ceil(3));
    let mut i = 0;
    while i < input.len() {
        let b0 = input[i];
        let b1 = if i + 1 < input.len() { input[i + 1] } else { 0 };
        let b2 = if i + 2 < input.len() { input[i + 2] } else { 0 };

        out.push(TABLE[(b0 >> 2) as usize] as char);
        out.push(TABLE[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if i + 1 < input.len() {
            out.push(TABLE[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize] as char);
        }
        if i + 2 < input.len() {
            out.push(TABLE[(b2 & 0x3f) as usize] as char);
        }
        i += 3;
    }
    out
}

fn generate_pkce_verifier() -> String {
    let mut seed = [0u8; 32];
    let filled = fs::File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut seed))
        .is_ok();
    if !filled {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let pid = std::process::id();
        let fallback = format!("graphite-pkce-{}-{}-{:p}", nanos, pid, &seed);
        seed = sha256_bytes(fallback.as_bytes());
    }
    base64url_encode(&seed)
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Only http:// and https:// URLs can be opened externally.".to_string());
    }
    if trimmed.chars().any(|c| c.is_control() || matches!(c, '"' | '\'' | '`' | '|' | '&' | ';' | '<' | '>')) {
        return Err("URL contains unsafe characters.".to_string());
    }

    #[cfg(target_os = "linux")]
    let status = Command::new("xdg-open").arg(trimmed).spawn();
    #[cfg(target_os = "macos")]
    let status = Command::new("open").arg(trimmed).spawn();
    #[cfg(target_os = "windows")]
    let status = Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", trimmed])
        .spawn();

    status
        .map(|_| ())
        .map_err(|e| format!("Failed to open browser URL: {}", e))
}

#[tauri::command]
pub async fn start_openrouter_oauth(
    app: AppHandle,
    state: State<'_, Arc<AgentBridgeState>>,
) -> Result<bool, String> {
    let verifier = generate_pkce_verifier();
    let challenge = base64url_encode(&sha256_bytes(verifier.as_bytes()));
    let rx = state.register_oauth_waiter();

    let auth_url = format!(
        "https://openrouter.ai/auth?callback_url=http%3A%2F%2F127.0.0.1%3A1429%2Foauth%2Fopenrouter&code_challenge={}&code_challenge_method=S256",
        challenge
    );
    open_external_url(auth_url)?;

    let code = tokio::time::timeout(std::time::Duration::from_secs(120), rx)
        .await
        .map_err(|_| "Timed out waiting for OpenRouter browser sign-in (120s).".to_string())?
        .map_err(|_| "OpenRouter sign-in callback was cancelled.".to_string())?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .post("https://openrouter.ai/api/v1/auth/keys")
        .json(&json!({
            "code": code,
            "code_verifier": verifier,
            "code_challenge_method": "S256"
        }))
        .send()
        .await
        .map_err(|e| format!("Failed to exchange OpenRouter OAuth code: {}", e))?;

    if !resp.status().is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        return Err(format!("OpenRouter key exchange failed: {}", err_body));
    }

    let val: Value = resp.json().await.map_err(|e| e.to_string())?;
    let key = val["key"]
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "OpenRouter OAuth response did not include an API key.".to_string())?;

    set_secret(app, "openrouter_api_key".to_string(), key)?;
    Ok(true)
}

#[tauri::command]
pub async fn start_google_oauth(
    app: AppHandle,
    state: State<'_, Arc<AgentBridgeState>>,
    client_id: String,
    client_secret: Option<String>,
) -> Result<bool, String> {
    let cid = client_id.trim();
    if cid.is_empty() {
        return Err("Enter your Google Cloud Desktop OAuth Client ID first.".to_string());
    }
    let verifier = generate_pkce_verifier();
    let challenge = base64url_encode(&sha256_bytes(verifier.as_bytes()));
    let rx = state.register_oauth_waiter();

    let scope = "https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.readonly%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdocuments%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fgmail.readonly%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fgmail.compose";
    let auth_url = format!(
        "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri=http%3A%2F%2F127.0.0.1%3A1429%2Foauth%2Fgoogle&response_type=code&scope={}&access_type=offline&prompt=consent&code_challenge={}&code_challenge_method=S256",
        cid, scope, challenge
    );
    open_external_url(auth_url)?;

    let code = tokio::time::timeout(std::time::Duration::from_secs(180), rx)
        .await
        .map_err(|_| "Timed out waiting for Google Workspace browser sign-in (180s).".to_string())?
        .map_err(|_| "Google sign-in callback was cancelled.".to_string())?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    let mut params = vec![
        ("client_id", cid.to_string()),
        ("code", code),
        ("code_verifier", verifier),
        ("grant_type", "authorization_code".to_string()),
        ("redirect_uri", "http://127.0.0.1:1429/oauth/google".to_string()),
    ];
    if let Some(sec) = client_secret.as_ref().filter(|s| !s.trim().is_empty()) {
        params.push(("client_secret", sec.trim().to_string()));
    }

    let resp = client
        .post("https://oauth2.googleapis.com/token")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("Failed to exchange Google OAuth code: {}", e))?;

    if !resp.status().is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        return Err(format!("Google token exchange failed: {}", err_body));
    }

    let val: Value = resp.json().await.map_err(|e| e.to_string())?;
    let access_token = val["access_token"]
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Google OAuth response did not include an access_token.".to_string())?;

    set_secret(app.clone(), "google_access_token".to_string(), access_token)?;
    set_secret(app.clone(), "google_client_id".to_string(), cid.to_string())?;
    if let Some(sec) = client_secret.filter(|s| !s.trim().is_empty()) {
        let _ = set_secret(app.clone(), "google_client_secret".to_string(), sec.trim().to_string());
    }
    if let Some(refresh) = val["refresh_token"].as_str().filter(|s| !s.trim().is_empty()) {
        let _ = set_secret(app, "google_refresh_token".to_string(), refresh.to_string());
    }
    Ok(true)
}

#[tauri::command]
pub async fn refresh_google_access_token(app: AppHandle) -> Result<bool, String> {
    let refresh_token = load_secret_internal(&app, "google_refresh_token")?
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| "No Google refresh_token stored. Sign in with Google again.".to_string())?;
    let client_id = load_secret_internal(&app, "google_client_id")?
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| "No Google client_id stored.".to_string())?;
    let client_secret = load_secret_internal(&app, "google_client_secret")?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    let mut params = vec![
        ("client_id", client_id),
        ("refresh_token", refresh_token),
        ("grant_type", "refresh_token".to_string()),
    ];
    if let Some(sec) = client_secret.filter(|s| !s.trim().is_empty()) {
        params.push(("client_secret", sec));
    }

    let resp = client
        .post("https://oauth2.googleapis.com/token")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("Google token refresh failed: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Google refresh HTTP {}", resp.status()));
    }
    let val: Value = resp.json().await.map_err(|e| e.to_string())?;
    let new_token = val["access_token"]
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Refresh response missing access_token.".to_string())?;
    set_secret(app, "google_access_token".to_string(), new_token)?;
    Ok(true)
}

fn strip_html_to_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len() / 2);
    let mut in_tag = false;
    let mut skip_block = false;
    let lower = html.to_lowercase();
    let bytes = html.as_bytes();
    let lbytes = lower.as_bytes();
    let mut i = 0;

    while i < bytes.len() {
        if !in_tag && i + 7 < lbytes.len() && (&lbytes[i..i + 7] == b"<script" || &lbytes[i..i + 6] == b"<style") {
            skip_block = true;
            in_tag = true;
            i += 1;
            continue;
        }
        if skip_block {
            if i + 9 <= lbytes.len() && (&lbytes[i..i + 9] == b"</script>" || &lbytes[i..i + 8] == b"</style>") {
                skip_block = false;
                in_tag = false;
                i += 8;
                continue;
            }
            i += 1;
            continue;
        }
        if bytes[i] == b'<' {
            in_tag = true;
            out.push(' ');
            i += 1;
            continue;
        }
        if bytes[i] == b'>' {
            in_tag = false;
            i += 1;
            continue;
        }
        if !in_tag {
            out.push(bytes[i] as char);
        }
        i += 1;
    }

    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[tauri::command]
pub async fn fetch_web_page(url: String) -> Result<String, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Web Browser node requires an http:// or https:// URL.".to_string());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("GraphiteStudio/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(trimmed)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch {}: {}", trimmed, e))?;

    if !resp.status().is_success() {
        return Err(format!("HTTP {} fetching {}", resp.status(), trimmed));
    }
    let body = resp.text().await.map_err(|e| e.to_string())?;
    let clean = strip_html_to_text(&body);
    Ok(clean.chars().take(18000).collect())
}

#[tauri::command]
pub fn open_browser_window(app: AppHandle, url: String, title: Option<String>) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Only http:// and https:// URLs can be opened.".to_string());
    }
    let parsed: tauri::Url = trimmed
        .parse()
        .map_err(|e| format!("Invalid URL: {}", e))?;
    let label = format!(
        "graphite_web_{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    );
    tauri::WebviewWindowBuilder::new(&app, label, tauri::WebviewUrl::External(parsed))
        .title(title.unwrap_or_else(|| "Graphite Browser".to_string()))
        .inner_size(1100.0, 760.0)
        .resizable(true)
        .build()
        .map_err(|e| format!("Failed to open native browser window: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn query_sqlite_readonly(db_path: String, sql: String) -> Result<String, String> {
    let trimmed_db = db_path.trim();
    let trimmed_sql = sql.trim();
    if trimmed_db.is_empty() || trimmed_sql.is_empty() {
        return Ok("[]".to_string());
    }
    let upper = trimmed_sql.to_uppercase();
    if !upper.starts_with("SELECT") && !upper.starts_with("WITH") && !upper.starts_with("PRAGMA") {
        return Err("Only read-only SELECT / WITH / PRAGMA queries are allowed.".to_string());
    }
    let sqlite = resolve_binary("sqlite3")
        .ok_or_else(|| "sqlite3 CLI not found on PATH; use Inline JSON Records or install sqlite3.".to_string())?;
    let out = Command::new(sqlite)
        .args(["-readonly", "-json", trimmed_db, trimmed_sql])
        .output()
        .map_err(|e| format!("Failed to execute sqlite3: {}", e))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[tauri::command]
pub async fn list_provider_models(
    app: AppHandle,
    provider: String,
    base_url: String,
) -> Result<Vec<String>, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    if provider == "ollama" {
        let base = if base_url.trim().is_empty() {
            "http://127.0.0.1:11434"
        } else {
            base_url.trim_end_matches('/')
        };
        let url = format!("{}/api/tags", base);
        let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Ok(vec![]);
        }
        let val: Value = resp.json().await.map_err(|e| e.to_string())?;
        let models = val["models"]
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(|m| m["name"].as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        return Ok(models);
    }

    if provider == "nous-portal" {
        let mut out: Vec<String> = Vec::new();
        let mut seen: HashSet<String> = HashSet::new();

        if let Ok(resp) = client
            .get("https://portal.nousresearch.com/api/nous/recommended-models")
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(val) = resp.json::<Value>().await {
                    collect_model_names(&val, &mut out, &mut seen);
                }
            }
        }

        let api_base = if base_url.trim().is_empty() {
            "https://inference-api.nousresearch.com/v1"
        } else {
            base_url.trim_end_matches('/')
        };
        let mut req = client.get(format!("{}/models", api_base));
        if let Ok(Some(key)) = load_secret_internal(&app, "nous_api_key") {
            if !key.trim().is_empty() {
                req = req.header("Authorization", format!("Bearer {}", key.trim()));
            }
        }
        if let Ok(resp) = req.send().await {
            if resp.status().is_success() {
                if let Ok(val) = resp.json::<Value>().await {
                    if let Some(arr) = val["data"].as_array() {
                        for m in arr {
                            if let Some(id) = m["id"].as_str() {
                                if seen.insert(id.to_string()) {
                                    out.push(id.to_string());
                                }
                            }
                        }
                    }
                }
            }
        }
        return Ok(out.into_iter().take(60).collect());
    }

    if matches!(
        provider.as_str(),
        "magnitude" | "openai-compatible" | "openai" | "openrouter" | "huggingface" | "kimi"
    ) {
        let url = format!("{}/models", base_url.trim_end_matches('/'));
        let mut req = client.get(&url);
        let key_ref = match provider.as_str() {
            "openai" => Some("openai_api_key"),
            "openrouter" => Some("openrouter_api_key"),
            "huggingface" => Some("huggingface_token"),
            "kimi" => Some("kimi_api_key"),
            _ => None,
        };
        if let Some(kref) = key_ref {
            if let Ok(Some(key)) = load_secret_internal(&app, kref) {
                if !key.trim().is_empty() {
                    req = req.header("Authorization", format!("Bearer {}", key.trim()));
                }
            }
        }
        let resp = req.send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Ok(vec![]);
        }
        let val: Value = resp.json().await.map_err(|e| e.to_string())?;
        let models = val["data"]
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(|m| m["id"].as_str().map(|s| s.to_string()))
                    .take(60)
                    .collect()
            })
            .unwrap_or_default();
        return Ok(models);
    }

    Ok(vec![])
}

#[tauri::command]
pub async fn detect_local_environment(app: AppHandle) -> Result<LocalEnvironmentInfo, String> {
    let ollama_models = list_provider_models(
        app.clone(),
        "ollama".into(),
        "http://127.0.0.1:11434".into(),
    )
    .await
    .unwrap_or_default();

    let nous_models = list_provider_models(
        app.clone(),
        "nous-portal".into(),
        "https://inference-api.nousresearch.com/v1".into(),
    )
    .await
    .unwrap_or_default();

    let hermes_bin = resolve_binary("hermes");
    let gh_bin = resolve_binary("gh");
    let github_authenticated = if let Some(ref gh) = gh_bin {
        Command::new(gh)
            .args(["auth", "status"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    } else {
        load_secret_internal(&app, "github_token")
            .ok()
            .flatten()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false)
    };

    let has_nous_key = load_secret_internal(&app, "nous_api_key")
        .ok()
        .flatten()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let nous_cli_authed = if let Some(ref hermes) = hermes_bin {
        Command::new(hermes)
            .args(["auth", "list"])
            .output()
            .map(|o| {
                if !o.status.success() {
                    return false;
                }
                let out = String::from_utf8_lossy(&o.stdout).to_lowercase();
                out.lines().any(|line| {
                    line.contains("nous")
                        && !line.contains("not authenticated")
                        && !line.contains("not logged in")
                        && !line.contains("expired")
                        && !line.contains("none")
                })
            })
            .unwrap_or(false)
    } else {
        false
    };

    Ok(LocalEnvironmentInfo {
        ollama_models,
        nous_models,
        cli_available: CliAvailability {
            hermes: hermes_bin.is_some(),
            claude: resolve_binary("claude").is_some(),
            codex: resolve_binary("codex").is_some(),
            opencode: resolve_binary("opencode").is_some(),
            gh: gh_bin.is_some(),
            llama_server: resolve_binary("llama-server").is_some(),
        },
        github_authenticated,
        nous_authenticated: has_nous_key || nous_cli_authed,
        hermes_memory_available: hermes_memories_dir().is_some(),
        agent_bridge_url: Some("http://127.0.0.1:1429".to_string()),
    })
}

#[tauri::command]
pub fn import_github_cli_token(app: AppHandle) -> Result<bool, String> {
    let gh = resolve_binary("gh").ok_or("GitHub CLI (gh) not found on PATH.")?;
    let out = Command::new(gh)
        .args(["auth", "token"])
        .output()
        .map_err(|e| format!("Failed to invoke gh auth token: {}", e))?;
    if !out.status.success() {
        return Ok(false);
    }
    let token = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if token.is_empty() {
        return Ok(false);
    }
    set_secret(app, "github_token".to_string(), token)?;
    Ok(true)
}

#[tauri::command]
pub fn read_hermes_memory() -> Result<Option<HermesMemoryPayload>, String> {
    let Some(dir) = hermes_memories_dir() else {
        return Ok(None);
    };
    let user_md = fs::read_to_string(dir.join("USER.md")).unwrap_or_default();
    let memory_md = fs::read_to_string(dir.join("MEMORY.md")).unwrap_or_default();
    Ok(Some(HermesMemoryPayload { user_md, memory_md }))
}

#[tauri::command]
pub fn append_hermes_memory(target: String, entry: String) -> Result<bool, String> {
    let cleaned = entry.trim();
    if cleaned.is_empty() {
        return Ok(false);
    }
    let Some(dir) = hermes_memories_dir() else {
        return Ok(false);
    };
    let file_path = if target == "user" {
        dir.join("USER.md")
    } else {
        dir.join("MEMORY.md")
    };
    let existing = fs::read_to_string(&file_path).unwrap_or_default();
    if existing.contains(cleaned) {
        return Ok(true);
    }
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&file_path)
        .map_err(|e| e.to_string())?;
    writeln!(file, "\n§ [Graphite Studio] {}", cleaned).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn list_system_fonts() -> Result<Vec<String>, String> {
    let mut set = std::collections::BTreeSet::<String>::new();

    // Linux / Unix: use fc-list if installed (fast, exact family names)
    if let Some(fc_list) = resolve_binary("fc-list") {
        if let Ok(out) = Command::new(fc_list).args([":", "family"]).output() {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    for part in line.split(',') {
                        let cleaned = part.trim().trim_matches('"').to_string();
                        if cleaned.len() >= 2 && cleaned.len() <= 80 && !cleaned.starts_with('.') {
                            set.insert(cleaned);
                        }
                    }
                }
            }
        }
    }

    // Windows: query real CSS font family names from Registry instead of raw .ttf filenames
    #[cfg(target_os = "windows")]
    if set.is_empty() {
        if let Ok(out) = Command::new("reg")
            .args(["query", r"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts"])
            .output()
        {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    let trimmed = line.trim();
                    if let Some((raw_name, _rest)) = trimmed.split_once("REG_SZ") {
                        let clean = raw_name
                            .trim()
                            .replace("(TrueType)", "")
                            .replace("(OpenType)", "")
                            .replace("(All res)", "")
                            .trim()
                            .to_string();
                        if clean.len() >= 2 && clean.len() <= 80 {
                            set.insert(clean);
                        }
                    }
                }
            }
        }
    }

    // Cross-platform fallback: scan standard font directories for .ttf/.otf/.woff2 filenames
    if set.is_empty() {
        let mut dirs: Vec<PathBuf> = vec![
            PathBuf::from("/usr/share/fonts"),
            PathBuf::from("/usr/local/share/fonts"),
            PathBuf::from("/Library/Fonts"),
            PathBuf::from("/System/Library/Fonts"),
            PathBuf::from("C:\\Windows\\Fonts"),
        ];
        if let Ok(home) = std::env::var("HOME") {
            dirs.push(PathBuf::from(&home).join(".local/share/fonts"));
            dirs.push(PathBuf::from(&home).join(".fonts"));
            dirs.push(PathBuf::from(&home).join("Library/Fonts"));
        }
        fn walk_fonts(dir: &std::path::Path, out: &mut std::collections::BTreeSet<String>, depth: usize) {
            if depth > 4 || !dir.is_dir() {
                return;
            }
            if let Ok(entries) = fs::read_dir(dir) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_dir() {
                        walk_fonts(&p, out, depth + 1);
                    } else if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                        if matches!(ext.to_ascii_lowercase().as_str(), "ttf" | "otf" | "ttc" | "woff2") {
                            if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                                let name = stem
                                    .split(['-', '_'])
                                    .next()
                                    .unwrap_or(stem)
                                    .trim()
                                    .to_string();
                                if name.len() >= 2 && name.len() <= 60 {
                                    out.insert(name);
                                }
                            }
                        }
                    }
                }
            }
        }
        for d in dirs {
            walk_fonts(&d, &mut set, 0);
        }
    }

    Ok(set.into_iter().take(600).collect())
}

#[cfg(target_os = "linux")]
fn linux_default_file_manager() -> String {
    Command::new("xdg-mime")
        .args(["query", "default", "inode/directory"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_ascii_lowercase())
        .unwrap_or_default()
}

#[cfg(target_os = "linux")]
fn linux_preferred_dialog_backend() -> &'static str {
    let default_fm = linux_default_file_manager();
    let desktop = std::env::var("XDG_CURRENT_DESKTOP")
        .unwrap_or_default()
        .to_ascii_lowercase();

    // Respect user's configured KDE/Dolphin default when kdialog is available
    if (default_fm.contains("dolphin") || desktop.contains("kde") || desktop.contains("plasma"))
        && resolve_binary("kdialog").is_some()
    {
        return "kdialog";
    }
    // Respect GTK/GNOME/XFCE/Cinnamon/MATE desktops when zenity is available
    if (desktop.contains("gnome")
        || desktop.contains("xfce")
        || desktop.contains("cinnamon")
        || desktop.contains("mate")
        || desktop.contains("budgie")
        || default_fm.contains("nautilus")
        || default_fm.contains("nemo")
        || default_fm.contains("thunar"))
        && resolve_binary("zenity").is_some()
    {
        return "zenity";
    }
    // Fall back to system XDG Desktop Portal via tauri-plugin-dialog
    "portal"
}

/// OS-specific native folder picker:
/// - Linux: respects user's configured desktop/default file manager (`kdialog` on KDE/Dolphin,
///   `zenity` on GNOME/XFCE/Cinnamon, or XDG Desktop Portal via tauri-plugin-dialog).
/// - Windows & macOS: returns `Ok(None)` so `tauri-plugin-dialog` opens native Windows Explorer / macOS Finder.
#[tauri::command]
pub fn pick_native_folder(title: Option<String>, start_dir: Option<String>) -> Result<Option<String>, String> {
    #[cfg(target_os = "linux")]
    {
        let initial = start_dir
            .filter(|s| !s.trim().is_empty())
            .or_else(|| std::env::var("HOME").ok())
            .unwrap_or_else(|| "/".to_string());
        match linux_preferred_dialog_backend() {
            "kdialog" => {
                if let Some(kdialog) = resolve_binary("kdialog") {
                    let mut cmd = Command::new(kdialog);
                    cmd.arg("--getexistingdirectory").arg(&initial);
                    if let Some(t) = title {
                        cmd.arg("--title").arg(t);
                    }
                    let out = cmd.output().map_err(|e| format!("kdialog failed: {}", e))?;
                    if out.status.success() {
                        let picked = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        super::project_fs::grant_dialog_path(&picked);
                        return Ok(Some(picked));
                    }
                    return Ok(Some(String::new()));
                }
            }
            "zenity" => {
                if let Some(zenity) = resolve_binary("zenity") {
                    let mut cmd = Command::new(zenity);
                    cmd.args(["--file-selection", "--directory"])
                        .arg(format!("--filename={}/", initial.trim_end_matches('/')));
                    if let Some(t) = title {
                        cmd.arg(format!("--title={}", t));
                    }
                    let out = cmd.output().map_err(|e| format!("zenity failed: {}", e))?;
                    if out.status.success() {
                        let picked = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        super::project_fs::grant_dialog_path(&picked);
                        return Ok(Some(picked));
                    }
                    return Ok(Some(String::new()));
                }
            }
            _ => {}
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = (title, start_dir);
    Ok(None)
}

#[tauri::command]
pub fn pick_native_file(
    app: tauri::AppHandle,
    title: Option<String>,
    extensions: Option<Vec<String>>,
    start_dir: Option<String>,
) -> Result<Option<String>, String> {
    #[cfg(target_os = "linux")]
    {
        let initial = start_dir.clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| std::env::var("HOME").ok())
            .unwrap_or_else(|| "/".to_string());
        match linux_preferred_dialog_backend() {
            "kdialog" => {
                if let Some(kdialog) = resolve_binary("kdialog") {
                    let filter = match extensions {
                        Some(exts) if !exts.is_empty() => {
                            let globs = exts
                                .iter()
                                .map(|e| format!("*.{}", e.trim_start_matches('.')))
                                .collect::<Vec<_>>()
                                .join(" ");
                            format!("Supported Files ({}) | All Files (*)", globs)
                        }
                        _ => "All Files (*)".to_string(),
                    };
                    let mut cmd = Command::new(kdialog);
                    cmd.arg("--getopenfilename").arg(&initial).arg(&filter);
                    if let Some(t) = title {
                        cmd.arg("--title").arg(t);
                    }
                    let out = cmd.output().map_err(|e| format!("kdialog failed: {}", e))?;
                    if out.status.success() {
                        let picked = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        super::project_fs::grant_dialog_path(&picked);
                        return Ok(Some(picked));
                    }
                    return Ok(Some(String::new()));
                }
            }
            "zenity" => {
                if let Some(zenity) = resolve_binary("zenity") {
                    let mut cmd = Command::new(zenity);
                    cmd.arg("--file-selection")
                        .arg(format!("--filename={}/", initial.trim_end_matches('/')));
                    if let Some(t) = title {
                        cmd.arg(format!("--title={}", t));
                    }
                    if let Some(exts) = extensions {
                        if !exts.is_empty() {
                            let globs = exts
                                .iter()
                                .map(|e| format!("*.{}", e.trim_start_matches('.')))
                                .collect::<Vec<_>>()
                                .join(" ");
                            cmd.arg(format!("--file-filter=Supported Files | {}", globs));
                        }
                    }
                    cmd.arg("--file-filter=All Files | *");
                    let out = cmd.output().map_err(|e| format!("zenity failed: {}", e))?;
                    if out.status.success() {
                        let picked = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        super::project_fs::grant_dialog_path(&picked);
                        return Ok(Some(picked));
                    }
                    return Ok(Some(String::new()));
                }
            }
            _ => {}
        }
    }
    // No kdialog/zenity (or a non-Linux host): show the dialog from RUST. Its result is
    // granted like any other, so the renderer never needs a path it invented - the
    // plugin-dialog fallback in tauriAdapter.ts becomes dead weight for the fs trio.
    pick_native_file_fallback(app, title.as_deref(), extensions.as_ref(), start_dir.as_deref())
}

fn pick_native_file_fallback(
    app: tauri::AppHandle,
    title: Option<&str>,
    extensions: Option<&Vec<String>>,
    start_dir: Option<&str>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let mut builder = app.dialog().file();
    if let Some(t) = title.filter(|t| !t.trim().is_empty()) {
        builder = builder.set_title(t);
    }
    if let Some(d) = start_dir.filter(|d| !d.trim().is_empty()) {
        builder = builder.set_directory(d);
    }
    if let Some(exts) = extensions.filter(|e| !e.is_empty()) {
        let globs: Vec<&str> = exts.iter().map(|e| e.trim_start_matches('.')).collect();
        builder = builder.add_filter("Supported Files", &globs);
    }
    let picked = builder.blocking_pick_file().and_then(|fp| fp.into_path().ok());
    match picked {
        Some(p) if !p.as_os_str().is_empty() => {
            let s = p.to_string_lossy().into_owned();
            super::project_fs::grant_dialog_path(&s);
            Ok(Some(s))
        }
        _ => Ok(None),
    }
}

#[tauri::command]
pub fn save_native_file(
    app: tauri::AppHandle,
    title: Option<String>,
    default_name: Option<String>,
    start_dir: Option<String>,
    extensions: Option<Vec<String>>,
    filter_label: Option<String>,
) -> Result<Option<String>, String> {
    #[cfg(target_os = "linux")]
    {
        let base_dir = start_dir.clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| std::env::var("HOME").ok())
            .unwrap_or_else(|| "/".to_string());
        let suggested = match default_name.as_deref() {
            Some(n) if !n.trim().is_empty() => PathBuf::from(&base_dir).join(n.trim()),
            _ => PathBuf::from(&base_dir).join("project.graphite.json"),
        };
        let label = filter_label
            .clone()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "Export File".to_string());
        let kdialog_filter = match &extensions {
            Some(exts) if !exts.is_empty() => {
                let globs = exts
                    .iter()
                    .map(|e| format!("*.{}", e.trim_start_matches('.')))
                    .collect::<Vec<_>>()
                    .join(" ");
                format!("{} ({}) | All Files (*)", label, globs)
            }
            _ => "Graphite Project (*.graphite.json *.json) | All Files (*)".to_string(),
        };
        match linux_preferred_dialog_backend() {
            "kdialog" => {
                if let Some(kdialog) = resolve_binary("kdialog") {
                    let mut cmd = Command::new(kdialog);
                    cmd.arg("--getsavefilename")
                        .arg(suggested.to_string_lossy().as_ref())
                        .arg(&kdialog_filter);
                    if let Some(t) = title {
                        cmd.arg("--title").arg(t);
                    }
                    let out = cmd.output().map_err(|e| format!("kdialog failed: {}", e))?;
                    if out.status.success() {
                        let picked = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        super::project_fs::grant_dialog_path(&picked);
                        return Ok(Some(picked));
                    }
                    return Ok(Some(String::new()));
                }
            }
            "zenity" => {
                if let Some(zenity) = resolve_binary("zenity") {
                    let mut cmd = Command::new(zenity);
                    cmd.args(["--file-selection", "--save", "--confirm-overwrite"])
                        .arg(format!("--filename={}", suggested.to_string_lossy()));
                    if let Some(t) = title {
                        cmd.arg(format!("--title={}", t));
                    }
                    if let Some(exts) = &extensions {
                        if !exts.is_empty() {
                            let globs = exts
                                .iter()
                                .map(|e| format!("*.{}", e.trim_start_matches('.')))
                                .collect::<Vec<_>>()
                                .join(" ");
                            cmd.arg(format!("--file-filter={} | {}", label, globs));
                        }
                    }
                    cmd.arg("--file-filter=All Files | *");
                    let out = cmd.output().map_err(|e| format!("zenity failed: {}", e))?;
                    if out.status.success() {
                        let picked = String::from_utf8_lossy(&out.stdout).trim().to_string();
                        super::project_fs::grant_dialog_path(&picked);
                        return Ok(Some(picked));
                    }
                    return Ok(Some(String::new()));
                }
            }
            _ => {}
        }
    }
    // See pick_native_file_fallback: the dialog is shown from Rust so its result can be
    // granted; the renderer never gets to name an unwitnessed absolute path.
    save_native_file_fallback(
        app,
        title.as_deref(),
        default_name.as_deref(),
        start_dir.as_deref(),
        extensions.as_ref(),
        filter_label.as_deref(),
    )
}

fn save_native_file_fallback(
    app: tauri::AppHandle,
    title: Option<&str>,
    default_name: Option<&str>,
    start_dir: Option<&str>,
    extensions: Option<&Vec<String>>,
    filter_label: Option<&str>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let mut builder = app.dialog().file();
    if let Some(t) = title.filter(|t| !t.trim().is_empty()) {
        builder = builder.set_title(t);
    }
    if let Some(d) = start_dir.filter(|d| !d.trim().is_empty()) {
        builder = builder.set_directory(d);
    }
    builder = builder.set_file_name(default_name.filter(|n| !n.trim().is_empty()).unwrap_or("project.graphite.json"));
    let globs: Vec<&str> = extensions
        .map(|e| e.iter().map(|s| s.trim_start_matches('.')).collect())
        .unwrap_or_else(|| vec!["json"]);
    builder = builder.add_filter(filter_label.filter(|l| !l.trim().is_empty()).unwrap_or("Export File"), &globs);
    let picked = builder.blocking_save_file().and_then(|fp| fp.into_path().ok());
    match picked {
        Some(p) if !p.as_os_str().is_empty() => {
            let s = p.to_string_lossy().into_owned();
            super::project_fs::grant_dialog_path(&s);
            Ok(Some(s))
        }
        _ => Ok(None),
    }
}

#[tauri::command]
pub fn reveal_in_file_manager(path: String) -> Result<(), String> {
    let target = PathBuf::from(path.trim());
    if !target.exists() {
        return Err("Path does not exist.".to_string());
    }
    #[cfg(target_os = "linux")]
    {
        // 1. Standard Freedesktop FileManager1 D-Bus call respects EVERY Linux desktop's default file manager
        if let (Some(dbus_send), Ok(canon)) = (resolve_binary("dbus-send"), fs::canonicalize(&target)) {
            let file_uri = format!("file://{}", canon.to_string_lossy());
            let status = Command::new(dbus_send)
                .args([
                    "--session",
                    "--dest=org.freedesktop.FileManager1",
                    "--type=method_call",
                    "/org/freedesktop/FileManager1",
                    "org.freedesktop.FileManager1.ShowItems",
                    &format!("array:string:{}", file_uri),
                    "string:",
                ])
                .status();
            if let Ok(st) = status {
                if st.success() {
                    return Ok(());
                }
            }
        }
        // 2. Fall back to the user's configured default inode/directory handler
        let default_fm = linux_default_file_manager();
        if default_fm.contains("dolphin") {
            if let Some(bin) = resolve_binary("dolphin") {
                let _ = Command::new(bin).arg("--select").arg(&target).spawn();
                return Ok(());
            }
        } else if default_fm.contains("nautilus") {
            if let Some(bin) = resolve_binary("nautilus") {
                let _ = Command::new(bin).arg("--select").arg(&target).spawn();
                return Ok(());
            }
        } else if default_fm.contains("nemo") {
            if let Some(bin) = resolve_binary("nemo") {
                let _ = Command::new(bin).arg(&target).spawn();
                return Ok(());
            }
        } else if default_fm.contains("thunar") {
            if let Some(bin) = resolve_binary("thunar") {
                let _ = Command::new(bin).arg(&target).spawn();
                return Ok(());
            }
        }
        // 3. Universal XDG fallback
        let open_dir = if target.is_dir() { &target } else { target.parent().unwrap_or(&target) };
        Command::new("xdg-open")
            .arg(open_dir)
            .spawn()
            .map_err(|e| format!("Failed to open system file manager: {}", e))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("-R")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Failed to open Finder: {}", e))?;
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("explorer");
        if target.is_file() {
            cmd.arg(format!("/select,{}", target.to_string_lossy()));
        } else {
            cmd.arg(&target);
        }
        cmd.spawn()
            .map_err(|e| format!("Failed to open Windows Explorer: {}", e))?;
        return Ok(());
    }
    #[allow(unreachable_code)]
    Ok(())
}

// =========================================================================
// NATIVE OS TEXT-TO-SPEECH (Read Aloud fallback when WebKitGTK has no voices)
// =========================================================================

static ACTIVE_TTS_CHILD: std::sync::OnceLock<std::sync::Mutex<Option<std::process::Child>>> =
    std::sync::OnceLock::new();

fn tts_slot() -> &'static std::sync::Mutex<Option<std::process::Child>> {
    ACTIVE_TTS_CHILD.get_or_init(|| std::sync::Mutex::new(None))
}

fn kill_active_tts() {
    if let Ok(mut guard) = tts_slot().lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[tauri::command]
pub fn stop_speech() -> Result<(), String> {
    kill_active_tts();
    #[cfg(target_os = "linux")]
    if let Some(spd) = resolve_binary("spd-say") {
        let _ = Command::new(spd).arg("--cancel").status();
    }
    Ok(())
}

#[tauri::command]
pub fn speak_text(text: String, rate: Option<f32>) -> Result<String, String> {
    let cleaned = text.trim();
    if cleaned.is_empty() {
        return Err("Nothing to read aloud yet.".to_string());
    }
    kill_active_tts();
    let speed = rate.unwrap_or(1.0).clamp(0.6, 1.8);

    #[cfg(target_os = "linux")]
    {
        if let Some(bin) = resolve_binary("espeak-ng").or_else(|| resolve_binary("espeak")) {
            let wpm = (165.0 * speed).round() as u32;
            let child = Command::new(&bin)
                .args(["-s", &wpm.to_string(), cleaned])
                .spawn()
                .map_err(|e| format!("Failed to start speech engine: {}", e))?;
            if let Ok(mut guard) = tts_slot().lock() {
                *guard = Some(child);
            }
            return Ok(bin.file_name().unwrap_or_default().to_string_lossy().to_string());
        }
        if let Some(bin) = resolve_binary("spd-say") {
            let pct = ((speed - 1.0) * 100.0).round() as i32;
            let child = Command::new(&bin)
                .args(["-r", &pct.to_string(), cleaned])
                .spawn()
                .map_err(|e| format!("Failed to start spd-say: {}", e))?;
            if let Ok(mut guard) = tts_slot().lock() {
                *guard = Some(child);
            }
            return Ok("spd-say".to_string());
        }
        if let Some(bin) = resolve_binary("flite") {
            let child = Command::new(&bin)
                .args(["-t", cleaned])
                .spawn()
                .map_err(|e| format!("Failed to start flite: {}", e))?;
            if let Ok(mut guard) = tts_slot().lock() {
                *guard = Some(child);
            }
            return Ok("flite".to_string());
        }
        return Err(
            "No Linux speech engine found. Install espeak-ng (Arch/CachyOS: `sudo pacman -S espeak-ng`, Ubuntu/Debian: `sudo apt install espeak-ng`) and try Read Aloud again."
                .to_string(),
        );
    }

    #[cfg(target_os = "macos")]
    {
        let wpm = (185.0 * speed).round() as u32;
        let child = Command::new("say")
            .args(["-r", &wpm.to_string(), cleaned])
            .spawn()
            .map_err(|e| format!("Failed to start macOS say: {}", e))?;
        if let Ok(mut guard) = tts_slot().lock() {
            *guard = Some(child);
        }
        return Ok("macos-say".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        let ps_rate = ((speed - 1.0) * 5.0).round() as i32;
        let safe_text = cleaned.replace('\'', "''").replace('\n', " ");
        let script = format!(
            "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = {}; $s.Speak('{}');",
            ps_rate.clamp(-6, 6),
            safe_text
        );
        let child = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
            .spawn()
            .map_err(|e| format!("Failed to start Windows SpeechSynthesizer: {}", e))?;
        if let Ok(mut guard) = tts_slot().lock() {
            *guard = Some(child);
        }
        return Ok("windows-sapi".to_string());
    }

    #[allow(unreachable_code)]
    Err("Native Read Aloud is unavailable on this platform.".to_string())
}

// =========================================================================
// HARDWARE GPU ACCELERATION PREFERENCES (Applied on Desktop Launch)
// =========================================================================

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GraphicsPrefs {
    pub gpu_mode: String, // "auto" | "gpu" | "software"
    pub effective_backend: String,
    pub platform: String,
    pub restart_required: bool,
}

pub fn graphics_prefs_path() -> Option<PathBuf> {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        if !xdg.trim().is_empty() {
            return Some(PathBuf::from(xdg).join("graphite-studio").join("graphics.json"));
        }
    }
    #[cfg(target_os = "windows")]
    if let Ok(appdata) = std::env::var("APPDATA") {
        return Some(PathBuf::from(appdata).join("graphite-studio").join("graphics.json"));
    }
    std::env::var("HOME")
        .ok()
        .map(|h| PathBuf::from(h).join(".config").join("graphite-studio").join("graphics.json"))
}

pub fn load_saved_gpu_mode() -> String {
    let Some(path) = graphics_prefs_path() else {
        return "auto".to_string();
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return "auto".to_string();
    };
    let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return "auto".to_string();
    };
    match val.get("gpuMode").and_then(|v| v.as_str()) {
        Some("gpu") => "gpu".to_string(),
        Some("software") => "software".to_string(),
        _ => "auto".to_string(),
    }
}

fn current_backend_label(mode: &str) -> String {
    #[cfg(target_os = "linux")]
    {
        if std::env::var("WEBKIT_DISABLE_COMPOSITING_MODE").ok().as_deref() == Some("1")
            || mode == "software"
        {
            return "WebKitGTK Software Safe Mode".to_string();
        }
        if std::env::var("WEBKIT_FORCE_COMPOSITING_MODE").ok().as_deref() == Some("1")
            || mode == "gpu"
        {
            return "WebKitGTK Hardware GPU Compositing".to_string();
        }
        return "WebKitGTK Auto (GPU-Preferred)".to_string();
    }
    #[cfg(target_os = "windows")]
    {
        return if mode == "software" {
            "WebView2 Software Renderer".to_string()
        } else {
            "WebView2 Hardware GPU (DirectComposition)".to_string()
        };
    }
    #[cfg(target_os = "macos")]
    {
        return if mode == "software" {
            "WKWebView Reduced-FX Mode".to_string()
        } else {
            "WKWebView Metal GPU Acceleration".to_string()
        };
    }
    #[allow(unreachable_code)]
    "Default WebView".to_string()
}

#[tauri::command]
pub fn get_graphics_prefs() -> Result<GraphicsPrefs, String> {
    let mode = load_saved_gpu_mode();
    Ok(GraphicsPrefs {
        effective_backend: current_backend_label(&mode),
        gpu_mode: mode,
        platform: std::env::consts::OS.to_string(),
        restart_required: false,
    })
}

#[tauri::command]
pub fn set_graphics_prefs(gpu_mode: String) -> Result<GraphicsPrefs, String> {
    let normalized = match gpu_mode.trim().to_ascii_lowercase().as_str() {
        "gpu" => "gpu",
        "software" => "software",
        _ => "auto",
    };
    if let Some(path) = graphics_prefs_path() {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let body = serde_json::json!({ "gpuMode": normalized }).to_string();
        fs::write(&path, body).map_err(|e| format!("Failed to save graphics prefs: {}", e))?;
    }
    Ok(GraphicsPrefs {
        effective_backend: current_backend_label(normalized),
        gpu_mode: normalized.to_string(),
        platform: std::env::consts::OS.to_string(),
        restart_required: true,
    })
}

// =========================================================================
// NATIVE OS DESKTOP NOTIFICATIONS (Bypasses WebKitGTK/WebView2 Permission Blocks)
// =========================================================================

#[tauri::command]
pub fn send_os_notification(title: String, body: String) -> Result<bool, String> {
    let clean_title = title.trim();
    let clean_body = body.trim();
    let safe_title = if clean_title.is_empty() {
        "Graphite Studio"
    } else {
        clean_title
    };

    #[cfg(target_os = "linux")]
    {
        if let Some(bin) = resolve_binary("notify-send") {
            let status = Command::new(&bin)
                .args([
                    "-a",
                    "Graphite Studio",
                    "-i",
                    "graphite-studio",
                    "--",
                    safe_title,
                    clean_body,
                ])
                .status()
                .map_err(|e| format!("Failed to invoke notify-send: {}", e))?;
            return Ok(status.success());
        }
        if let Some(bin) = resolve_binary("gdbus") {
            let status = Command::new(&bin)
                .args([
                    "call",
                    "--session",
                    "--dest=org.freedesktop.Notifications",
                    "--object-path=/org/freedesktop/Notifications",
                    "--method=org.freedesktop.Notifications.Notify",
                    "Graphite Studio",
                    "0",
                    "graphite-studio",
                    safe_title,
                    clean_body,
                    "[]",
                    "{}",
                    "5000",
                ])
                .status()
                .map_err(|e| format!("Failed to invoke gdbus notification: {}", e))?;
            return Ok(status.success());
        }
        return Err("No Linux notification daemon CLI found (install libnotify / notify-send).".to_string());
    }

    #[cfg(target_os = "macos")]
    {
        let esc_title = safe_title.replace('\\', "\\\\").replace('"', "\\\"");
        let esc_body = clean_body.replace('\\', "\\\\").replace('"', "\\\"");
        let script = format!(
            "display notification \"{}\" with title \"{}\"",
            esc_body, esc_title
        );
        let status = Command::new("osascript")
            .args(["-e", &script])
            .status()
            .map_err(|e| format!("Failed to invoke osascript notification: {}", e))?;
        return Ok(status.success());
    }

    #[cfg(target_os = "windows")]
    {
        let esc_title = safe_title.replace('\'', "''").replace('\n', " ");
        let esc_body = clean_body.replace('\'', "''").replace('\n', " ");
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.BalloonTipTitle = '{}'; $n.BalloonTipText = '{}'; $n.Visible = $true; $n.ShowBalloonTip(4000); Start-Sleep -Milliseconds 300; $n.Dispose();",
            esc_title, esc_body
        );
        let status = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
            .status()
            .map_err(|e| format!("Failed to send Windows notification: {}", e))?;
        return Ok(status.success());
    }

    #[allow(unreachable_code)]
    Ok(false)
}

// =========================================================================
// VOICESTUDIO LOCAL TTS BRIDGE (CORS-free OpenAI-compatible /v1/audio/speech)
// =========================================================================

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VoiceStudioVoice {
    pub id: String,
    pub name: String,
    pub kind: String, // "profile" | "builtin"
    pub description: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VoiceStudioStatus {
    pub available: bool,
    pub version: Option<String>,
    pub engine: Option<String>,
    pub device: Option<String>,
    pub base_url: String,
    pub voices: Vec<VoiceStudioVoice>,
}

fn validate_voicestudio_base_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let base = if trimmed.is_empty() {
        "http://127.0.0.1:3900"
    } else {
        trimmed
    };
    if !(base.starts_with("http://127.0.0.1")
        || base.starts_with("http://localhost")
        || base.starts_with("https://"))
    {
        return Err(
            "VoiceStudio Base URL must start with http://127.0.0.1, http://localhost, or https://."
                .to_string(),
        );
    }
    Ok(base.to_string())
}

#[tauri::command]
pub async fn voicestudio_status(base_url: String) -> Result<VoiceStudioStatus, String> {
    let base = validate_voicestudio_base_url(&base_url)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(4))
        .build()
        .map_err(|e| e.to_string())?;

    let health_resp = match client.get(format!("{}/health", base)).send().await {
        Ok(r) if r.status().is_success() => r,
        _ => {
            return Ok(VoiceStudioStatus {
                available: false,
                version: None,
                engine: None,
                device: None,
                base_url: base,
                voices: Vec::new(),
            });
        }
    };

    let health: Value = health_resp.json().await.unwrap_or_else(|_| json!({}));
    let version = health["version"].as_str().map(|s| s.to_string());
    let engine = health["engine"].as_str().map(|s| s.to_string());
    let device = health["device"].as_str().map(|s| s.to_string());

    let mut voices: Vec<VoiceStudioVoice> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    // 1. User's custom VoiceStudio cloned / designed voice profiles first
    if let Ok(resp) = client.get(format!("{}/profiles", base)).send().await {
        if resp.status().is_success() {
            if let Ok(arr) = resp.json::<Vec<Value>>().await {
                for item in arr {
                    let id = item["id"].as_str().unwrap_or("").trim().to_string();
                    let name = item["name"].as_str().unwrap_or(&id).trim().to_string();
                    if !id.is_empty() && seen.insert(id.clone()) {
                        let desc = item["description"]
                            .as_str()
                            .filter(|s| !s.trim().is_empty())
                            .map(|s| s.to_string());
                        voices.push(VoiceStudioVoice {
                            id,
                            name,
                            kind: "profile".to_string(),
                            description: desc,
                        });
                    }
                }
            }
        }
    }

    // 2. Engine default + OpenAI-compatible voices
    if seen.insert("default".to_string()) {
        voices.push(VoiceStudioVoice {
            id: "default".to_string(),
            name: "Active Engine Default".to_string(),
            kind: "builtin".to_string(),
            description: Some("Uses whichever voice is active in VoiceStudio.".to_string()),
        });
    }

    if let Ok(resp) = client.get(format!("{}/v1/audio/voices", base)).send().await {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<Value>().await {
                if let Some(arr) = val["voices"].as_array() {
                    for item in arr {
                        let id = item["voice_id"]
                            .as_str()
                            .or_else(|| item["id"].as_str())
                            .unwrap_or("")
                            .trim()
                            .to_string();
                        let name = item["name"].as_str().unwrap_or(&id).trim().to_string();
                        if !id.is_empty() && seen.insert(id.clone()) {
                            let desc = item["description"]
                                .as_str()
                                .filter(|s| !s.trim().is_empty())
                                .map(|s| s.to_string());
                            voices.push(VoiceStudioVoice {
                                id,
                                name,
                                kind: "builtin".to_string(),
                                description: desc,
                            });
                        }
                    }
                }
            }
        }
    }

    Ok(VoiceStudioStatus {
        available: true,
        version,
        engine,
        device,
        base_url: base,
        voices,
    })
}

#[tauri::command]
pub async fn voicestudio_synthesize(
    base_url: String,
    text: String,
    voice: String,
    speed: Option<f32>,
) -> Result<Vec<u8>, String> {
    let base = validate_voicestudio_base_url(&base_url)?;
    let cleaned = text.trim();
    if cleaned.is_empty() {
        return Err("Nothing to synthesise.".to_string());
    }
    let clamped_speed = speed.unwrap_or(1.0).clamp(0.25, 4.0);
    let voice_id = if voice.trim().is_empty() {
        "default".to_string()
    } else {
        voice.trim().to_string()
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|e| e.to_string())?;

    let payload = json!({
        "input": cleaned,
        "voice": voice_id,
        "response_format": "wav",
        "speed": clamped_speed
    });

    let resp = client
        .post(format!("{}/v1/audio/speech", base))
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Could not reach VoiceStudio at {}: {}", base, e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_body = resp.text().await.unwrap_or_default();
        return Err(format!("VoiceStudio HTTP {}: {}", status, err_body));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Failed reading VoiceStudio audio bytes: {}", e))?;
    Ok(bytes.to_vec())
}