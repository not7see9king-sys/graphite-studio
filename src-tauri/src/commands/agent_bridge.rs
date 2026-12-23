use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::oneshot;

pub struct AgentBridgeState {
    pub snapshot: Mutex<Value>,
    pub pending: Mutex<HashMap<String, oneshot::Sender<Value>>>,
    pub oauth_code_tx: Mutex<Option<oneshot::Sender<String>>>,
}

impl AgentBridgeState {
    pub fn new() -> Self {
        Self {
            snapshot: Mutex::new(json!({
                "status": "initializing",
                "projectTitle": "Graphite Studio",
                "nodes": [],
                "edges": []
            })),
            pending: Mutex::new(HashMap::new()),
            oauth_code_tx: Mutex::new(None),
        }
    }

    pub fn register_oauth_waiter(&self) -> oneshot::Receiver<String> {
        let (tx, rx) = oneshot::channel::<String>();
        if let Ok(mut guard) = self.oauth_code_tx.lock() {
            *guard = Some(tx);
        }
        rx
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct BridgeCommandEvent {
    request_id: String,
    action: String,
    payload: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ActionRequest {
    action: String,
    #[serde(default)]
    payload: Value,
}

#[tauri::command]
pub fn sync_agent_bridge_state(state: State<'_, Arc<AgentBridgeState>>, snapshot: Value) {
    if let Ok(mut guard) = state.snapshot.lock() {
        *guard = snapshot;
    }
}

#[tauri::command]
pub fn resolve_agent_bridge_response(
    state: State<'_, Arc<AgentBridgeState>>,
    request_id: String,
    result: Value,
) {
    if let Ok(mut map) = state.pending.lock() {
        if let Some(tx) = map.remove(&request_id) {
            let _ = tx.send(result);
        }
    }
}

fn http_json_response(status: &str, body: &Value) -> Vec<u8> {
    let json_str = serde_json::to_string_pretty(body).unwrap_or_else(|_| "{}".to_string());
    format!(
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        json_str.len(),
        json_str
    )
    .into_bytes()
}

fn http_html_response(status: &str, html: &str) -> Vec<u8> {
    format!(
        "HTTP/1.1 {}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        html.len(),
        html
    )
    .into_bytes()
}

fn extract_query_param(path: &str, key: &str) -> Option<String> {
    let query = path.split_once('?')?.1;
    for pair in query.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        if k == key {
            let mut decoded = String::new();
            let bytes = v.as_bytes();
            let mut i = 0;
            while i < bytes.len() {
                if bytes[i] == b'%' && i + 2 < bytes.len() {
                    if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                        if let Ok(b) = u8::from_str_radix(hex, 16) {
                            decoded.push(b as char);
                            i += 3;
                            continue;
                        }
                    }
                } else if bytes[i] == b'+' {
                    decoded.push(' ');
                    i += 1;
                    continue;
                }
                decoded.push(bytes[i] as char);
                i += 1;
            }
            if !decoded.is_empty() {
                return Some(decoded);
            }
        }
    }
    None
}

pub fn spawn_agent_bridge_server(app: AppHandle, state: Arc<AgentBridgeState>) {
    tauri::async_runtime::spawn(async move {
        let listener = match TcpListener::bind("127.0.0.1:1429").await {
            Ok(l) => l,
            Err(_) => return, // Port already bound by another instance
        };

        loop {
            let Ok((mut socket, _addr)) = listener.accept().await else {
                continue;
            };
            let app_clone = app.clone();
            let state_clone = Arc::clone(&state);

            tauri::async_runtime::spawn(async move {
                let mut raw_bytes = Vec::with_capacity(8192);
                let mut chunk = [0u8; 8192];
                let mut expected_total: Option<usize> = None;
                loop {
                    let read_res = tokio::time::timeout(
                        std::time::Duration::from_secs(3),
                        socket.read(&mut chunk),
                    )
                    .await;
                    let Ok(Ok(n)) = read_res else {
                        break;
                    };
                    if n == 0 {
                        break;
                    }
                    raw_bytes.extend_from_slice(&chunk[..n]);
                    if expected_total.is_none() {
                        if let Some(pos) = raw_bytes
                            .windows(4)
                            .position(|w| w == b"\r\n\r\n")
                        {
                            let header_str = String::from_utf8_lossy(&raw_bytes[..pos]);
                            let content_len = header_str
                                .lines()
                                .find_map(|line| {
                                    let (k, v) = line.split_once(':')?;
                                    if k.trim().eq_ignore_ascii_case("content-length") {
                                        v.trim().parse::<usize>().ok()
                                    } else {
                                        None
                                    }
                                })
                                .unwrap_or(0);
                            expected_total = Some(pos + 4 + content_len);
                        }
                    }
                    if let Some(total) = expected_total {
                        if raw_bytes.len() >= total {
                            break;
                        }
                    }
                    if raw_bytes.len() >= 1_048_576 {
                        break;
                    }
                }
                if raw_bytes.is_empty() {
                    return;
                }
                let raw = String::from_utf8_lossy(&raw_bytes);
                let mut lines = raw.lines();
                let first_line = lines.next().unwrap_or("");
                let mut parts = first_line.split_whitespace();
                let method = parts.next().unwrap_or("GET");
                let path = parts.next().unwrap_or("/");

                if method == "OPTIONS" {
                    let resp = http_json_response("200 OK", &json!({ "ok": true }));
                    let _ = socket.write_all(&resp).await;
                    return;
                }

                if method == "GET" && (path == "/" || path == "/health") {
                    let resp = http_json_response(
                        "200 OK",
                        &json!({
                            "ok": true,
                            "app": "Graphite Studio",
                            "bridge": "127.0.0.1:1429",
                            "endpoints": ["GET /health", "GET /state", "POST /action"]
                        }),
                    );
                    let _ = socket.write_all(&resp).await;
                    return;
                }

                if method == "GET"
                    && (path.starts_with("/oauth/openrouter") || path.starts_with("/oauth/google"))
                {
                    let provider_label = if path.starts_with("/oauth/google") {
                        "Google Workspace"
                    } else {
                        "OpenRouter"
                    };
                    if let Some(code) = extract_query_param(path, "code") {
                        if let Ok(mut guard) = state_clone.oauth_code_tx.lock() {
                            if let Some(tx) = guard.take() {
                                let _ = tx.send(code);
                            }
                        }
                        let html = format!(
                            "<!doctype html><html><body style=\"font-family:system-ui,sans-serif;background:#0b1120;color:#e2e8f0;display:flex;align-items:center;justify-content:center;height:100vh;margin:0\"><div style=\"text-align:center;max-width:420px;padding:24px;border:1px solid #1e293b;border-radius:14px;background:#0f172a\"><h2 style=\"margin:0 0 8px;color:#38bdf8\">Signed in with {}</h2><p style=\"margin:0;color:#94a3b8;font-size:14px\">Your Graphite Studio session is connected. You can close this tab and return to Graphite Studio.</p></div></body></html>",
                            provider_label
                        );
                        let resp = http_html_response("200 OK", &html);
                        let _ = socket.write_all(&resp).await;
                    } else {
                        let html = format!(
                            "<!doctype html><html><body style=\"font-family:system-ui,sans-serif;background:#0b1120;color:#fca5a5;padding:32px\"><h3>{} sign-in cancelled or missing code.</h3></body></html>",
                            provider_label
                        );
                        let resp = http_html_response("400 Bad Request", &html);
                        let _ = socket.write_all(&resp).await;
                    }
                    return;
                }

                if method == "GET" && path == "/state" {
                    let snap = state_clone
                        .snapshot
                        .lock()
                        .map(|g| g.clone())
                        .unwrap_or_else(|_| json!({}));
                    let resp = http_json_response("200 OK", &snap);
                    let _ = socket.write_all(&resp).await;
                    return;
                }

                if method == "POST" && path == "/action" {
                    let body_str = raw.split("\r\n\r\n").nth(1).unwrap_or("").trim();
                    let parsed: Result<ActionRequest, _> = serde_json::from_str(body_str);
                    match parsed {
                        Err(e) => {
                            let resp = http_json_response(
                                "400 Bad Request",
                                &json!({ "ok": false, "error": format!("Invalid JSON body: {}", e) }),
                            );
                            let _ = socket.write_all(&resp).await;
                        }
                        Ok(req) => {
                            let req_id = format!(
                                "br_{}_{}",
                                std::time::SystemTime::now()
                                    .duration_since(std::time::UNIX_EPOCH)
                                    .map(|d| d.as_millis())
                                    .unwrap_or(0),
                                req.action
                            );
                            let (tx, rx) = oneshot::channel::<Value>();
                            if let Ok(mut map) = state_clone.pending.lock() {
                                map.insert(req_id.clone(), tx);
                            }

                            let _ = app_clone.emit(
                                "agent-bridge-command",
                                BridgeCommandEvent {
                                    request_id: req_id.clone(),
                                    action: req.action,
                                    payload: req.payload,
                                },
                            );

                            let reply = match tokio::time::timeout(
                                std::time::Duration::from_secs(30),
                                rx,
                            )
                            .await
                            {
                                Ok(Ok(val)) => http_json_response("200 OK", &val),
                                _ => {
                                    if let Ok(mut map) = state_clone.pending.lock() {
                                        map.remove(&req_id);
                                    }
                                    http_json_response(
                                        "504 Gateway Timeout",
                                        &json!({ "ok": false, "error": "Frontend did not respond within 30s" }),
                                    )
                                }
                            };
                            let _ = socket.write_all(&reply).await;
                        }
                    }
                    return;
                }

                let resp = http_json_response("404 Not Found", &json!({ "ok": false, "error": "Unknown route" }));
                let _ = socket.write_all(&resp).await;
            });
        }
    });
}
