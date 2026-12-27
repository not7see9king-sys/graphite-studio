use crate::commands::local_bridges::resolve_binary;
use crate::commands::secrets::load_secret_internal;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::process::Command;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AIProxyPayload {
    pub stream_id: String,
    pub provider: String,
    pub base_url: String,
    pub model: String,
    pub system_prompt: String,
    pub user_prompt: String,
    pub temperature: f64,
    pub effort: Option<String>,
    pub max_tokens: Option<u32>,
    pub timeout_sec: Option<u64>,
    pub api_key_ref: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StreamChunkEvent {
    pub stream_id: String,
    pub delta: String,
    pub done: bool,
    pub thinking_delta: Option<String>,
    pub activity: Option<String>,
}

fn strip_ansi(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' {
            if matches!(chars.peek(), Some('[')) {
                chars.next();
                while let Some(nc) = chars.next() {
                    if nc.is_ascii_alphabetic() {
                        break;
                    }
                }
            }
            continue;
        }
        out.push(c);
    }
    out
}

fn split_think_tags(raw: &str) -> (String, String) {
    let mut clean = raw.to_string();
    let mut thinking_parts: Vec<String> = Vec::new();
    while let Some(start) = clean.find("<think>") {
        if let Some(rel_end) = clean[start + 7..].find("</think>") {
            let end = start + 7 + rel_end;
            let segment = clean[start + 7..end].trim().to_string();
            if !segment.is_empty() {
                thinking_parts.push(segment);
            }
            clean.replace_range(start..end + 8, "");
        } else {
            let segment = clean[start + 7..].trim().to_string();
            if !segment.is_empty() {
                thinking_parts.push(segment);
            }
            clean.truncate(start);
            break;
        }
    }
    (clean.trim().to_string(), thinking_parts.join("\n\n"))
}

async fn run_cli_subscription(payload: &AIProxyPayload) -> Result<(String, String, Vec<String>), String> {
    let effort_tag = payload.effort.as_deref().unwrap_or("medium");
    let combined_prompt = format!(
        "SYSTEM INSTRUCTIONS (Effort: {}):\n{}\n\nUSER REQUEST:\n{}",
        effort_tag, payload.system_prompt, payload.user_prompt
    );

    let reasoning_level = match effort_tag {
        "xhigh" => "high",
        "high" => "high",
        "low" => "low",
        _ => "medium",
    };

    let (bin_name, args): (&str, Vec<String>) = match payload.provider.as_str() {
        "hermes-cli" => {
            let mut a = vec![
                "chat".into(),
                "-Q".into(),
                "--oneshot".into(),
                "--reasoning".into(),
                reasoning_level.into(),
            ];
            let m = payload.model.trim();
            if !m.is_empty() && m != "default" && m != "hermes-default" {
                a.push("-m".into());
                a.push(m.to_string());
            }
            a.push("-q".into());
            a.push(combined_prompt);
            ("hermes", a)
        }
        "nous-portal" => {
            let mut a = vec![
                "chat".into(),
                "--provider".into(),
                "nous".into(),
                "-Q".into(),
                "--oneshot".into(),
                "--reasoning".into(),
                reasoning_level.into(),
            ];
            let m = payload.model.trim();
            if !m.is_empty() && m != "default" {
                a.push("-m".into());
                a.push(m.to_string());
            }
            a.push("-q".into());
            a.push(combined_prompt);
            ("hermes", a)
        }
        "claude-cli" => {
            let mut a = vec!["-p".into(), combined_prompt];
            if !payload.model.trim().is_empty() && payload.model != "default" {
                a.push("--model".into());
                a.push(payload.model.clone());
            }
            ("claude", a)
        }
        "codex-cli" => {
            let mut a = vec!["exec".into()];
            if !payload.model.trim().is_empty() && payload.model != "default" {
                a.push("-m".into());
                a.push(payload.model.clone());
            }
            a.push(combined_prompt);
            ("codex", a)
        }
        "opencode-cli" => {
            let mut a = vec!["run".into()];
            if !payload.model.trim().is_empty() && payload.model != "default" {
                a.push("-m".into());
                a.push(payload.model.clone());
            }
            a.push(combined_prompt);
            ("opencode", a)
        }
        _ => return Err(format!("Unsupported CLI provider: {}", payload.provider)),
    };

    let bin_path = resolve_binary(bin_name)
        .ok_or_else(|| format!("CLI binary '{}' not found on this machine.", bin_name))?;

    let output = Command::new(bin_path)
        .args(&args)
        .output()
        .await
        .map_err(|e| format!("Failed to execute {} CLI: {}", bin_name, e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        return Err(format!(
            "{} CLI exited with {}: {} {}",
            bin_name,
            output.status,
            stderr.trim(),
            stdout.trim()
        ));
    }

    let stdout_raw = strip_ansi(&String::from_utf8_lossy(&output.stdout));
    let stderr_raw = strip_ansi(&String::from_utf8_lossy(&output.stderr));
    let (clean_content, think_text) = split_think_tags(&stdout_raw);

    let activity_lines: Vec<String> = stderr_raw
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && l.len() <= 220)
        .take(12)
        .map(|l| l.to_string())
        .collect();

    Ok((clean_content, think_text, activity_lines))
}


/// Retry policy for the Ollama stream: only while nothing has been received, and only once.
/// A retry after tokens have arrived would duplicate text the caller has already seen streamed,
/// which is worse than an honest failure - so the check is on content, not on attempt alone.
fn should_retry_ollama_stream(received_chars: usize, attempt: usize, max_attempts: usize) -> bool {
    received_chars == 0 && attempt < max_attempts
}

/// Make sure the model is resident before the real request, because a request that arrives while
/// Ollama is still loading a multi-gigabyte model can be reset mid-stream - the writer sees
/// "error decoding response body" for a request that would have succeeded a few seconds later.
/// The warm-up call absorbs that reset (its result is discarded), then we wait for residency.
async fn ensure_ollama_model_resident(client: &reqwest::Client, base_url: &str, model: &str) {
    let base = base_url.trim_end_matches('/');
    let resident = |body: &str| body.contains(&format!("\"{}\"", model));

    if let Ok(resp) = client.get(format!("{}/api/ps", base)).send().await {
        if let Ok(text) = resp.text().await {
            if resident(&text) {
                return; // already loaded: no warm-up needed
            }
        }
    }

    // Trigger the load. This call is allowed to fail; all we want is the load started.
    let _ = client
        .post(format!("{}/api/generate", base))
        .json(&serde_json::json!({
            "model": model,
            "prompt": "",
            "stream": false,
            "options": { "num_predict": 1 }
        }))
        .send()
        .await;

    for _ in 0..40 {
        tokio::time::sleep(std::time::Duration::from_millis(1500)).await;
        if let Ok(resp) = client.get(format!("{}/api/ps", base)).send().await {
            if let Ok(text) = resp.text().await {
                if resident(&text) {
                    return;
                }
            }
        }
    }
}

#[tauri::command]
pub async fn stream_ai_completion(
    app: AppHandle,
    payload: AIProxyPayload,
) -> Result<String, String> {
    let provider = payload.provider.as_str();

    // Subscription CLI bridges (Hermes, Claude Code, ChatGPT Codex, OpenCode)
    if matches!(
        provider,
        "hermes-cli" | "claude-cli" | "codex-cli" | "opencode-cli"
    ) {
        let (full_text, thinking_text, activity_lines) = run_cli_subscription(&payload).await?;
        for act in activity_lines {
            let _ = app.emit(
                "ai-stream-chunk",
                StreamChunkEvent {
                    stream_id: payload.stream_id.clone(),
                    delta: String::new(),
                    done: false,
                    thinking_delta: None,
                    activity: Some(act),
                },
            );
        }
        if !thinking_text.is_empty() {
            let _ = app.emit(
                "ai-stream-chunk",
                StreamChunkEvent {
                    stream_id: payload.stream_id.clone(),
                    delta: String::new(),
                    done: false,
                    thinking_delta: Some(thinking_text),
                    activity: None,
                },
            );
        }
        let _ = app.emit(
            "ai-stream-chunk",
            StreamChunkEvent {
                stream_id: payload.stream_id.clone(),
                delta: full_text.clone(),
                done: false,
                thinking_delta: None,
                activity: None,
            },
        );
        let _ = app.emit(
            "ai-stream-chunk",
            StreamChunkEvent {
                stream_id: payload.stream_id,
                delta: String::new(),
                done: true,
                thinking_delta: None,
                activity: None,
            },
        );
        return Ok(full_text);
    }

    let api_key = match &payload.api_key_ref {
        Some(key_ref) if !key_ref.is_empty() => load_secret_internal(&app, key_ref)?,
        _ => None,
    };

    // Nous Portal OAuth subscription bridge via signed-in Hermes OAuth when no direct API key is saved
    if provider == "nous-portal"
        && api_key
            .as_deref()
            .map(|s| s.trim().is_empty())
            .unwrap_or(true)
    {
        let (full_text, thinking_text, activity_lines) = run_cli_subscription(&payload).await?;
        for act in activity_lines {
            let _ = app.emit(
                "ai-stream-chunk",
                StreamChunkEvent {
                    stream_id: payload.stream_id.clone(),
                    delta: String::new(),
                    done: false,
                    thinking_delta: None,
                    activity: Some(act),
                },
            );
        }
        if !thinking_text.is_empty() {
            let _ = app.emit(
                "ai-stream-chunk",
                StreamChunkEvent {
                    stream_id: payload.stream_id.clone(),
                    delta: String::new(),
                    done: false,
                    thinking_delta: Some(thinking_text),
                    activity: None,
                },
            );
        }
        let _ = app.emit(
            "ai-stream-chunk",
            StreamChunkEvent {
                stream_id: payload.stream_id.clone(),
                delta: full_text.clone(),
                done: false,
                thinking_delta: None,
                activity: None,
            },
        );
        let _ = app.emit(
            "ai-stream-chunk",
            StreamChunkEvent {
                stream_id: payload.stream_id,
                delta: String::new(),
                done: true,
                thinking_delta: None,
                activity: None,
            },
        );
        return Ok(full_text);
    }

    let timeout_secs = payload.timeout_sec.unwrap_or(180).clamp(15, 1200);
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let effort = payload.effort.as_deref().unwrap_or("medium");
    let mut full_text = String::new();

    if provider == "ollama" {
        let url = format!("{}/api/chat", payload.base_url.trim_end_matches('/'));
        let num_ctx: u32 = match effort {
            "xhigh" => 16384,
            "high" => 8192,
            "low" => 4096,
            _ => 6144,
        };
        let enable_thinking = matches!(effort, "high" | "xhigh");
        let body = json!({
            "model": payload.model,
            "stream": true,
            "think": enable_thinking,
            "options": {
                "temperature": payload.temperature,
                "num_ctx": num_ctx,
                "num_predict": payload.max_tokens.unwrap_or(4096)
            },
            "messages": [
                { "role": "system", "content": payload.system_prompt },
                { "role": "user", "content": payload.user_prompt }
            ]
        });

        // A cold model load can reset the connection before the first byte arrives, which reaches
        // the UI as "error decoding response body" - the writer sees a failure for a request that
        // would have succeeded seconds later. Retry once, but ONLY while nothing has streamed:
        // retrying after tokens have arrived would duplicate text in the caller's buffer.
        // A total-request timeout is wrong for a stream: a slow local model that is still
        // emitting tokens is not a failure, but the shared 180s wall clock kills it mid-sentence
        // ("stream interrupted after 28 characters"). Streaming uses an inactivity timeout
        // instead - no chunk for two minutes means genuinely dead, progress means keep going.
        let stream_client = reqwest::Client::builder()
            .read_timeout(std::time::Duration::from_secs(120))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        // Wait for the model to be resident before streaming, so a cold load cannot reset us.
        ensure_ollama_model_resident(&stream_client, &payload.base_url, &payload.model).await;

        const MAX_ATTEMPTS: usize = 2;
        let mut thinking_fallback = String::new();
        let mut attempt = 0usize;

        while attempt < MAX_ATTEMPTS {
            attempt += 1;
            let resp = match stream_client.post(&url).json(&body).send().await {
                Ok(resp) => resp,
                Err(e) => {
                    let msg = format!("Ollama connection error ({}): {}", url, e);
                    if !should_retry_ollama_stream(full_text.trim().chars().count(), attempt, MAX_ATTEMPTS) {
                        return Err(msg);
                    }
                    tokio::time::sleep(std::time::Duration::from_millis(800)).await;
                    continue;
                }
            };

            if !resp.status().is_success() {
                let err = resp.text().await.unwrap_or_default();
                return Err(format!("Ollama error: {}", err));
            }

            let mut stream = resp.bytes_stream();
            let mut buf = String::new();
            let mut read_error: Option<String> = None;

            while let Some(chunk) = stream.next().await {
                let bytes = match chunk {
                    Ok(bytes) => bytes,
                    Err(e) => {
                        read_error = Some(e.to_string());
                        break;
                    }
                };
                buf.push_str(&String::from_utf8_lossy(&bytes));
                while let Some(idx) = buf.find('\n') {
                    let line = buf[..idx].trim().to_string();
                    buf.drain(..=idx);
                    if line.is_empty() {
                        continue;
                    }
                    if let Ok(val) = serde_json::from_str::<Value>(&line) {
                        if let Some(think_delta) = val["message"]["thinking"].as_str() {
                            if !think_delta.is_empty() {
                                thinking_fallback.push_str(think_delta);
                                let _ = app.emit(
                                    "ai-stream-chunk",
                                    StreamChunkEvent {
                                        stream_id: payload.stream_id.clone(),
                                        delta: String::new(),
                                        done: false,
                                        thinking_delta: Some(think_delta.to_string()),
                                        activity: None,
                                    },
                                );
                            }
                        }
                        if let Some(delta) = val["message"]["content"].as_str() {
                            if !delta.is_empty() {
                                full_text.push_str(delta);
                                let _ = app.emit(
                                    "ai-stream-chunk",
                                    StreamChunkEvent {
                                        stream_id: payload.stream_id.clone(),
                                        delta: delta.to_string(),
                                        done: false,
                                        thinking_delta: None,
                                        activity: None,
                                    },
                                );
                            }
                        }
                    }
                }
            }

            match read_error {
                None => break, // clean end of stream
                Some(e) => {
                    let seen = full_text.trim().chars().count();
                    if should_retry_ollama_stream(seen, attempt, MAX_ATTEMPTS) {
                        // nothing arrived: safe to re-issue the whole request
                        tokio::time::sleep(std::time::Duration::from_millis(800)).await;
                        continue;
                    }
                    return Err(format!(
                        "Ollama stream interrupted after {} characters: {}. The partial text is kept.",
                        seen, e
                    ));
                }
            }
        }

        if full_text.trim().is_empty() && !thinking_fallback.trim().is_empty() {
            return Err(
                "Ollama model spent its token budget inside internal thinking with empty final content. Switch Effort to Low/Medium or increase max tokens."
                    .to_string(),
            );
        }
    } else if provider == "anthropic" {
        let key = api_key.ok_or("Missing Anthropic API key in Engine Settings")?;
        let url = format!("{}/messages", payload.base_url.trim_end_matches('/'));
        let body = json!({
            "model": payload.model,
            "max_tokens": payload.max_tokens.unwrap_or(4096),
            "temperature": payload.temperature,
            "system": payload.system_prompt,
            "messages": [{ "role": "user", "content": payload.user_prompt }]
        });
        let resp = client
            .post(&url)
            .header("Content-Type", "application/json")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Anthropic request failed: {}", e))?;
        let text_body = resp.text().await.unwrap_or_default();
        let val: Value = serde_json::from_str(&text_body)
            .map_err(|_| format!("Invalid Anthropic response: {}", text_body))?;
        if let Some(err) = val.get("error") {
            return Err(format!("Anthropic API error: {}", err));
        }
        if let Some(blocks) = val["content"].as_array() {
            for blk in blocks {
                if blk["type"].as_str() == Some("thinking") {
                    if let Some(th) = blk["thinking"].as_str() {
                        let _ = app.emit(
                            "ai-stream-chunk",
                            StreamChunkEvent {
                                stream_id: payload.stream_id.clone(),
                                delta: String::new(),
                                done: false,
                                thinking_delta: Some(th.to_string()),
                                activity: None,
                            },
                        );
                    }
                } else if blk["type"].as_str() == Some("text") {
                    if let Some(t) = blk["text"].as_str() {
                        full_text.push_str(t);
                    }
                }
            }
        }
        let _ = app.emit(
            "ai-stream-chunk",
            StreamChunkEvent {
                stream_id: payload.stream_id.clone(),
                delta: full_text.clone(),
                done: false,
                thinking_delta: None,
                activity: None,
            },
        );
    } else if provider == "gemini" {
        let key = api_key.ok_or("Missing Gemini API key in Engine Settings")?;
        let base = if payload.base_url.trim().is_empty() {
            "https://generativelanguage.googleapis.com/v1beta"
        } else {
            payload.base_url.trim_end_matches('/')
        };
        let url = format!(
            "{}/models/{}:generateContent?key={}",
            base, payload.model, key
        );
        let body = json!({
            "system_instruction": { "parts": [{ "text": payload.system_prompt }] },
            "contents": [{ "role": "user", "parts": [{ "text": payload.user_prompt }] }],
            "generationConfig": {
                "temperature": payload.temperature,
                "maxOutputTokens": payload.max_tokens.unwrap_or(4096)
            }
        });
        let resp = client
            .post(&url)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Gemini request failed: {}", e))?;
        let text_body = resp.text().await.unwrap_or_default();
        let val: Value = serde_json::from_str(&text_body)
            .map_err(|_| format!("Invalid Gemini response: {}", text_body))?;
        if let Some(err) = val.get("error") {
            return Err(format!("Gemini API error: {}", err));
        }
        full_text = val["candidates"][0]["content"]["parts"][0]["text"]
            .as_str()
            .unwrap_or_default()
            .to_string();
        let _ = app.emit(
            "ai-stream-chunk",
            StreamChunkEvent {
                stream_id: payload.stream_id.clone(),
                delta: full_text.clone(),
                done: false,
                thinking_delta: None,
                activity: None,
            },
        );
    } else {
        // OpenAI, GitHub Models, OpenRouter, or OpenAI-compatible SSE streaming
        let url = format!(
            "{}/chat/completions",
            payload.base_url.trim_end_matches('/')
        );
        let mut req = client.post(&url).header("Content-Type", "application/json");
        if let Some(key) = api_key {
            req = req.header("Authorization", format!("Bearer {}", key));
        }
        if provider == "openrouter" {
            req = req
                .header("HTTP-Referer", "https://github.com/not7see9king-sys/graphite-studio")
                .header("X-Title", "Graphite Studio");
        }
        let mut body = json!({
            "model": payload.model,
            "temperature": payload.temperature,
            "max_tokens": payload.max_tokens.unwrap_or(4096),
            "stream": true,
            "messages": [
                { "role": "system", "content": payload.system_prompt },
                { "role": "user", "content": payload.user_prompt }
            ]
        });
        if matches!(provider, "openai" | "openrouter") {
            let mapped = if effort == "xhigh" { "high" } else { effort };
            if let Some(obj) = body.as_object_mut() {
                obj.insert("reasoning_effort".into(), json!(mapped));
            }
        }

        let resp = req
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("OpenAI-compat request failed ({}): {}", url, e))?;

        if !resp.status().is_success() {
            let err = resp.text().await.unwrap_or_default();
            return Err(format!("Provider error: {}", err));
        }

        let mut stream = resp.bytes_stream();
        let mut buf = String::new();
        while let Some(chunk) = stream.next().await {
            let bytes = chunk.map_err(|e| e.to_string())?;
            buf.push_str(&String::from_utf8_lossy(&bytes));
            while let Some(idx) = buf.find('\n') {
                let line = buf[..idx].trim().to_string();
                buf.drain(..=idx);
                if !line.starts_with("data:") {
                    continue;
                }
                let data = line.trim_start_matches("data:").trim();
                if data == "[DONE]" {
                    break;
                }
                if let Ok(val) = serde_json::from_str::<Value>(data) {
                    if let Some(rdelta) = val["choices"][0]["delta"]["reasoning_content"]
                        .as_str()
                        .or_else(|| val["choices"][0]["delta"]["reasoning"].as_str())
                    {
                        if !rdelta.is_empty() {
                            let _ = app.emit(
                                "ai-stream-chunk",
                                StreamChunkEvent {
                                    stream_id: payload.stream_id.clone(),
                                    delta: String::new(),
                                    done: false,
                                    thinking_delta: Some(rdelta.to_string()),
                                    activity: None,
                                },
                            );
                        }
                    }
                    if let Some(delta) = val["choices"][0]["delta"]["content"].as_str() {
                        full_text.push_str(delta);
                        let _ = app.emit(
                            "ai-stream-chunk",
                            StreamChunkEvent {
                                stream_id: payload.stream_id.clone(),
                                delta: delta.to_string(),
                                done: false,
                                thinking_delta: None,
                                activity: None,
                            },
                        );
                    }
                }
            }
        }
    }

    let _ = app.emit(
        "ai-stream-chunk",
        StreamChunkEvent {
            stream_id: payload.stream_id,
            delta: String::new(),
            done: true,
            thinking_delta: None,
            activity: None,
        },
    );
    Ok(full_text)
}

#[cfg(test)]
mod retry_policy_tests {
    use super::should_retry_ollama_stream;

    #[test]
    fn a_cold_load_reset_before_the_first_token_is_retried() {
        // nothing streamed yet, first attempt, one retry allowed
        assert!(should_retry_ollama_stream(0, 1, 2));
    }

    #[test]
    fn a_stream_that_already_delivered_text_is_never_replayed() {
        // retrying here would duplicate prose the writer has already seen
        assert!(!should_retry_ollama_stream(1, 1, 2));
        assert!(!should_retry_ollama_stream(4096, 1, 2));
    }

    #[test]
    fn the_retry_happens_once_not_in_a_loop() {
        assert!(!should_retry_ollama_stream(0, 2, 2));
    }
}
