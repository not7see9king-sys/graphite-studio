#!/usr/bin/env node
/**
 * Graphite Studio Local Companion Bridge (`graphite-bridge`)
 *
 * Exposes a strictly loopback-only (`127.0.0.1:47391`), Bearer-token-authenticated HTTP/SSE bridge
 * so the Graphite Studio Web App (`https://sudobot.work/graphite/` or `http://localhost:1420`)
 * can drive local CLI subscriptions (`hermes-cli`, `claude-cli`, `codex-cli`, `opencode-cli`),
 * Nous Portal via existing `hermes login` OAuth, local Ollama (without editing OLLAMA_ORIGINS),
 * local llama-server / LM Studio, Hermes memory (`~/.hermes/memories`), and local VoiceStudio.
 *
 * Security model:
 * - Binds strictly to 127.0.0.1 (never 0.0.0.0).
 * - CORS restricted to https://sudobot.work, http://localhost:*, http://127.0.0.1:* (+ optional GRAPHITE_BRIDGE_EXTRA_ORIGIN).
 * - Every non-health endpoint requires `Authorization: Bearer <token>` (constant-time compare).
 * - Token auto-generated (32 random bytes hex) with 0600 permissions at ~/.config/graphite-studio/companion_token.
 * - Never executes arbitrary shell commands: only fixed allowlisted CLI binaries with explicit argv arrays.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEFAULT_PORT = Number(process.env.GRAPHITE_BRIDGE_PORT || 47391);
const BRIDGE_VERSION = '1.0.0';
const MAX_BODY_BYTES = 16 * 1024 * 1024;

export function getCompanionTokenPath() {
  if (process.env.GRAPHITE_BRIDGE_TOKEN_PATH) {
    return process.env.GRAPHITE_BRIDGE_TOKEN_PATH;
  }
  const xdg = process.env.XDG_CONFIG_HOME?.trim();
  if (xdg) return path.join(xdg, 'graphite-studio', 'companion_token');
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'graphite-studio', 'companion_token');
  }
  return path.join(os.homedir(), '.config', 'graphite-studio', 'companion_token');
}

export function loadOrCreateCompanionToken(tokenPath = getCompanionTokenPath()) {
  try {
    const existing = fs.readFileSync(tokenPath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // Generate new token
  }
  const token = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(tokenPath), { recursive: true });
  fs.writeFileSync(tokenPath, `${token}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(tokenPath, 0o600);
  } catch {
    // Windows ignores POSIX chmod
  }
  return token;
}

export function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  const trimmed = origin.trim();
  if (trimmed === 'https://sudobot.work' || trimmed.endsWith('.sudobot.work')) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) return true;
  const extra = process.env.GRAPHITE_BRIDGE_EXTRA_ORIGIN?.trim();
  if (extra && trimmed === extra) return true;
  return false;
}

export function constantTimeBearerMatch(authHeader, expectedToken) {
  if (!authHeader || !expectedToken) return false;
  const m = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!m) return false;
  const a = Buffer.from(m[1].trim(), 'utf8');
  const b = Buffer.from(expectedToken, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolveBinary(name) {
  const home = os.homedir();
  const candidates = [
    path.join(home, '.local', 'bin', name),
    path.join(home, '.hermes', 'hermes-agent', '.hermes', 'bin', name),
    path.join(home, '.npm-global', 'bin', name),
    path.join(home, '.cargo', 'bin', name),
    `/usr/local/bin/${name}`,
    `/usr/bin/${name}`,
  ];
  const envPath = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of envPath) {
    candidates.push(path.join(dir, name));
    if (process.platform === 'win32') {
      candidates.push(path.join(dir, `${name}.exe`), path.join(dir, `${name}.cmd`));
    }
  }
  for (const p of candidates) {
    try {
      fs.accessSync(p, fs.constants.X_OK);
      const st = fs.statSync(p);
      if (st.isFile()) return p;
    } catch {
      // keep searching
    }
  }
  return null;
}

function execFileQuiet(bin, args, timeoutMs = 4000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendSseEvent(res, payload) {
  if (res.writableEnded) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function isLocalHttpUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '::1')
    );
  } catch {
    return false;
  }
}

function hasHermesNousAuth() {
  try {
    const authPath = path.join(os.homedir(), '.hermes', 'auth.json');
    const raw = fs.readFileSync(authPath, 'utf8');
    const parsed = JSON.parse(raw);
    const providers = parsed?.providers ?? parsed;
    const nous = providers?.nous ?? providers?.['nous-portal'] ?? null;
    if (!nous) return false;
    return Boolean(
      nous.access_token || nous.api_key || nous.token || nous.agent_key || (typeof nous === 'string' && nous.length > 8)
    );
  } catch {
    return false;
  }
}

function extractThinkTags(text) {
  let clean = text;
  const thinkingParts = [];
  while (true) {
    const start = clean.indexOf('<think>');
    if (start === -1) break;
    const end = clean.indexOf('</think>', start + 7);
    if (end !== -1) {
      const seg = clean.slice(start + 7, end).trim();
      if (seg) thinkingParts.push(seg);
      clean = clean.slice(0, start) + clean.slice(end + 8);
    } else {
      const seg = clean.slice(start + 7).trim();
      if (seg) thinkingParts.push(seg);
      clean = clean.slice(0, start);
      break;
    }
  }
  return { content: clean.trim(), thinking: thinkingParts.join('\n\n') };
}

function collectModelNames(val, out, seen) {
  if (typeof val === 'string') {
    const s = val.trim();
    if (s && s.includes('/') && !s.startsWith('http') && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) collectModelNames(item, out, seen);
    return;
  }
  if (val && typeof val === 'object') {
    for (const key of ['id', 'model', 'model_id', 'name', 'slug']) {
      if (typeof val[key] === 'string' && val[key].trim() && !seen.has(val[key].trim())) {
        seen.add(val[key].trim());
        out.push(val[key].trim());
      }
    }
    for (const v of Object.values(val)) collectModelNames(v, out, seen);
  }
}

async function listModelsForProvider(provider, baseUrl, apiKey) {
  if (provider === 'ollama') {
    const base = (baseUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');
    if (!isLocalHttpUrl(base)) return [];
    try {
      const r = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(4000) });
      if (!r.ok) return [];
      const data = await r.json();
      return (data?.models ?? []).map((m) => m?.name).filter(Boolean);
    } catch {
      return [];
    }
  }

  if (provider === 'nous-portal') {
    const out = [];
    const seen = new Set();
    try {
      const r = await fetch('https://portal.nousresearch.com/api/nous/recommended-models', {
        signal: AbortSignal.timeout(5000),
      });
      if (r.ok) {
        collectModelNames(await r.json(), out, seen);
      }
    } catch {
      // optional public list
    }
    const apiBase = (baseUrl || 'https://inference-api.nousresearch.com/v1').replace(/\/$/, '');
    try {
      const headers = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const r = await fetch(`${apiBase}/models`, { headers, signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const data = await r.json();
        for (const m of data?.data ?? []) {
          if (m?.id && !seen.has(m.id)) {
            seen.add(m.id);
            out.push(m.id);
          }
        }
      }
    } catch {
      // ignore
    }
    return out;
  }

  if (provider === 'openai-compatible' || provider === 'magnitude') {
    const base = (baseUrl || '').replace(/\/$/, '');
    if (!base || !isLocalHttpUrl(base)) return [];
    try {
      const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
      const r = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(4000) });
      if (!r.ok) return [];
      const data = await r.json();
      return (data?.data ?? []).map((m) => m?.id).filter(Boolean);
    } catch {
      return [];
    }
  }

  return [];
}

export function buildCliCommandSpec(payload) {
  const effortTag = payload.effort || 'medium';
  const combinedPrompt = `SYSTEM INSTRUCTIONS (Effort: ${effortTag}):\n${payload.systemPrompt || ''}\n\nUSER REQUEST:\n${payload.userPrompt || ''}`;
  const reasoningLevel = effortTag === 'xhigh' || effortTag === 'high' ? 'high' : effortTag === 'low' ? 'low' : 'medium';
  const model = String(payload.model || '').trim();

  switch (payload.provider) {
    case 'hermes-cli': {
      const args = ['chat', '-Q', '--oneshot', '--reasoning', reasoningLevel];
      if (model && model !== 'default' && model !== 'hermes-default') args.push('-m', model);
      args.push('-q', combinedPrompt);
      return { binName: 'hermes', args };
    }
    case 'nous-portal': {
      const args = ['chat', '--provider', 'nous', '-Q', '--oneshot', '--reasoning', reasoningLevel];
      if (model && model !== 'default') args.push('-m', model);
      args.push('-q', combinedPrompt);
      return { binName: 'hermes', args };
    }
    case 'claude-cli': {
      const args = ['-p', combinedPrompt];
      if (model && model !== 'default') args.push('--model', model);
      return { binName: 'claude', args };
    }
    case 'codex-cli': {
      const args = ['exec'];
      if (model && model !== 'default') args.push('-m', model);
      args.push(combinedPrompt);
      return { binName: 'codex', args };
    }
    case 'opencode-cli': {
      const args = ['run'];
      if (model && model !== 'default') args.push('-m', model);
      args.push(combinedPrompt);
      return { binName: 'opencode', args };
    }
    default:
      return null;
  }
}

async function handleStreamRequest(req, res, payload) {
  const provider = String(payload.provider || '').trim();
  const timeoutSec = Math.max(15, Math.min(1200, Number(payload.requestTimeoutSec) || 180));

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-store',
    Connection: 'keep-alive',
  });

  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), timeoutSec * 1000);
  req.on('close', () => {
    clearTimeout(timer);
    abortController.abort();
  });

  try {
    // 1) Local Ollama proxy (CORS-free, live NDJSON -> SSE)
    if (provider === 'ollama') {
      const base = String(payload.baseUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');
      if (!isLocalHttpUrl(base)) {
        sendSseEvent(res, { error: 'Ollama proxy only permits localhost/127.0.0.1 endpoints.', done: true });
        res.end();
        return;
      }
      const enableThinking = payload.effort === 'high' || payload.effort === 'xhigh';
      const upstream = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortController.signal,
        body: JSON.stringify({
          model: payload.model,
          stream: true,
          think: enableThinking,
          options: {
            temperature: payload.temperature ?? 0.7,
            num_ctx: payload.effort === 'xhigh' ? 16384 : payload.effort === 'high' ? 8192 : 4096,
            num_predict: payload.maxTokens ?? 4096,
          },
          messages: [
            { role: 'system', content: payload.systemPrompt || '' },
            { role: 'user', content: payload.userPrompt || '' },
          ],
        }),
      });
      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => '');
        sendSseEvent(res, { error: `Ollama HTTP ${upstream.status}: ${errText}`, done: true });
        res.end();
        return;
      }
      const reader = upstream.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      let sawContent = false;
      let sawThinking = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl = buf.indexOf('\n');
        while (nl !== -1) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) {
            try {
              const obj = JSON.parse(line);
              const delta = obj?.message?.content ?? '';
              const thinkingDelta = obj?.message?.thinking ?? '';
              if (delta) sawContent = true;
              if (thinkingDelta) sawThinking = true;
              if (delta || thinkingDelta || obj?.done) {
                sendSseEvent(res, {
                  delta,
                  thinkingDelta: thinkingDelta || undefined,
                  done: Boolean(obj?.done),
                });
              }
            } catch {
              // skip malformed line
            }
          }
          nl = buf.indexOf('\n');
        }
      }
      if (!sawContent && sawThinking) {
        sendSseEvent(res, {
          error: 'Ollama spent its token budget inside thinking with empty final content. Switch Effort to Low/Medium.',
          done: true,
        });
      } else {
        sendSseEvent(res, { delta: '', done: true });
      }
      res.end();
      return;
    }

    // 2) Local OpenAI-compatible / llama-server / hermes proxy pass-through
    if (provider === 'openai-compatible' || provider === 'magnitude') {
      const base = String(payload.baseUrl || '').replace(/\/$/, '');
      if (!base || !isLocalHttpUrl(base)) {
        sendSseEvent(res, { error: 'Local proxy only permits localhost/127.0.0.1 OpenAI-compatible URLs.', done: true });
        res.end();
        return;
      }
      const headers = { 'Content-Type': 'application/json' };
      if (payload.apiKey) headers.Authorization = `Bearer ${payload.apiKey}`;
      const upstream = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        signal: abortController.signal,
        body: JSON.stringify({
          model: payload.model,
          temperature: payload.temperature ?? 0.7,
          max_tokens: payload.maxTokens ?? 4096,
          stream: true,
          messages: [
            { role: 'system', content: payload.systemPrompt || '' },
            { role: 'user', content: payload.userPrompt || '' },
          ],
        }),
      });
      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => '');
        sendSseEvent(res, { error: `Local server HTTP ${upstream.status}: ${errText}`, done: true });
        res.end();
        return;
      }
      const reader = upstream.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl = buf.indexOf('\n');
        while (nl !== -1) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line.startsWith('data:')) {
            const raw = line.slice(5).trim();
            if (raw && raw !== '[DONE]') {
              try {
                const obj = JSON.parse(raw);
                const d = obj?.choices?.[0]?.delta;
                const delta = d?.content ?? '';
                const thinkingDelta = d?.reasoning_content ?? d?.reasoning ?? '';
                if (delta || thinkingDelta) {
                  sendSseEvent(res, { delta, thinkingDelta: thinkingDelta || undefined, done: false });
                }
              } catch {
                // ignore
              }
            }
          }
          nl = buf.indexOf('\n');
        }
      }
      sendSseEvent(res, { delta: '', done: true });
      res.end();
      return;
    }

    // 3) CLI Subscription Bridges (hermes-cli, nous-portal via hermes OAuth, claude-cli, codex-cli, opencode-cli)
    const spec = buildCliCommandSpec(payload);
    if (!spec) {
      sendSseEvent(res, { error: `Unsupported bridge provider: ${provider}`, done: true });
      res.end();
      return;
    }
    const binPath = resolveBinary(spec.binName);
    if (!binPath) {
      sendSseEvent(res, {
        error: `CLI binary '${spec.binName}' was not found on PATH on this machine.`,
        done: true,
      });
      res.end();
      return;
    }

    sendSseEvent(res, { delta: '', activity: `Running local ${spec.binName} CLI...`, done: false });

    const child = spawn(binPath, spec.args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });

    const onAbort = () => {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    };
    abortController.signal.addEventListener('abort', onAbort, { once: true });

    let rawStdout = '';
    let rawStderr = '';
    let streamedLen = 0;

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      rawStdout += text;
      // Stream immediately once we are not inside an open <think> block
      const openThink = rawStdout.lastIndexOf('<think>');
      const closeThink = rawStdout.lastIndexOf('</think>');
      if (openThink === -1 || closeThink > openThink) {
        const parsed = extractThinkTags(rawStdout);
        if (parsed.content.length > streamedLen) {
          const delta = parsed.content.slice(streamedLen);
          streamedLen = parsed.content.length;
          sendSseEvent(res, { delta, done: false });
        }
      }
    });

    child.stderr.on('data', (chunk) => {
      rawStderr += chunk.toString('utf8');
    });

    await new Promise((resolve) => {
      child.on('error', (err) => {
        sendSseEvent(res, { error: `Failed to spawn ${spec.binName}: ${err.message}`, done: true });
        resolve();
      });
      child.on('close', (code) => {
        if (code !== 0) {
          sendSseEvent(res, {
            error: `${spec.binName} CLI exited with code ${code}: ${(rawStderr || rawStdout).trim().slice(0, 600)}`,
            done: true,
          });
          resolve();
          return;
        }
        const parsed = extractThinkTags(rawStdout);
        const remaining = parsed.content.length > streamedLen ? parsed.content.slice(streamedLen) : '';
        sendSseEvent(res, {
          delta: remaining,
          thinkingDelta: parsed.thinking || undefined,
          done: true,
        });
        resolve();
      });
    });

    res.end();
  } catch (err) {
    sendSseEvent(res, { error: err instanceof Error ? err.message : String(err), done: true });
    res.end();
  } finally {
    clearTimeout(timer);
  }
}

export function createCompanionBridgeServer({ token } = {}) {
  const activeToken = token || loadOrCreateCompanionToken();

  const server = http.createServer(async (req, res) => {
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', 'http://127.0.0.1');

    // Public liveness endpoint (zero secrets exposed)
    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        service: 'graphite-bridge',
        version: BRIDGE_VERSION,
      });
      return;
    }

    // All remaining endpoints require valid Bearer token
    if (!constantTimeBearerMatch(req.headers.authorization, activeToken)) {
      sendJson(res, 401, { error: 'Unauthorized: invalid or missing Companion Bridge Bearer token.' });
      return;
    }

    try {
      if (req.method === 'GET' && url.pathname === '/env') {
        const hermesBin = resolveBinary('hermes');
        const claudeBin = resolveBinary('claude');
        const codexBin = resolveBinary('codex');
        const opencodeBin = resolveBinary('opencode');
        const ghBin = resolveBinary('gh');
        const llamaServerBin = resolveBinary('llama-server');

        const [ollamaModels, nousModels, ghRes] = await Promise.all([
          listModelsForProvider('ollama', 'http://127.0.0.1:11434'),
          listModelsForProvider('nous-portal', 'https://inference-api.nousresearch.com/v1'),
          ghBin ? execFileQuiet(ghBin, ['auth', 'status'], 3000) : Promise.resolve({ ok: false }),
        ]);

        const memDir = path.join(os.homedir(), '.hermes', 'memories');
        const hermesMemoryAvailable =
          fs.existsSync(path.join(memDir, 'USER.md')) || fs.existsSync(path.join(memDir, 'MEMORY.md'));

        sendJson(res, 200, {
          ollamaModels,
          nousModels,
          cliAvailable: {
            hermes: Boolean(hermesBin),
            claude: Boolean(claudeBin),
            codex: Boolean(codexBin),
            opencode: Boolean(opencodeBin),
            gh: Boolean(ghBin),
            llamaServer: Boolean(llamaServerBin),
          },
          nousAuthenticated: Boolean(hermesBin) && hasHermesNousAuth(),
          githubAuthenticated: Boolean(ghRes.ok),
          hermesMemoryAvailable,
          agentBridgeUrl: null,
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/models') {
        const provider = url.searchParams.get('provider') || '';
        const baseUrl = url.searchParams.get('baseUrl') || '';
        const models = await listModelsForProvider(provider, baseUrl);
        sendJson(res, 200, { models });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/stream') {
        const payload = await readJsonBody(req);
        await handleStreamRequest(req, res, payload);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/hermes-memory') {
        const memDir = path.join(os.homedir(), '.hermes', 'memories');
        const userPath = path.join(memDir, 'USER.md');
        const memPath = path.join(memDir, 'MEMORY.md');
        if (!fs.existsSync(userPath) && !fs.existsSync(memPath)) {
          sendJson(res, 200, null);
          return;
        }
        const userMd = fs.existsSync(userPath) ? fs.readFileSync(userPath, 'utf8') : '';
        const memoryMd = fs.existsSync(memPath) ? fs.readFileSync(memPath, 'utf8') : '';
        sendJson(res, 200, { userMd, memoryMd });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/hermes-memory') {
        const body = await readJsonBody(req);
        const target = body.target === 'user' ? 'USER.md' : 'MEMORY.md';
        const entry = String(body.entry || '').trim();
        if (!entry) {
          sendJson(res, 400, { error: 'Empty memory entry.' });
          return;
        }
        const memDir = path.join(os.homedir(), '.hermes', 'memories');
        fs.mkdirSync(memDir, { recursive: true });
        fs.appendFileSync(path.join(memDir, target), `\n- ${entry}\n`, 'utf8');
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/voicestudio/status') {
        const base = (url.searchParams.get('baseUrl') || 'http://127.0.0.1:3900').replace(/\/$/, '');
        if (!isLocalHttpUrl(base)) {
          sendJson(res, 400, { error: 'VoiceStudio URL must be localhost/127.0.0.1.' });
          return;
        }
        try {
          const hRes = await fetch(`${base}/health`, { signal: AbortSignal.timeout(3000) });
          if (!hRes.ok) {
            sendJson(res, 200, { available: false, baseUrl: base, voices: [] });
            return;
          }
          const health = await hRes.json().catch(() => ({}));
          const voices = [];
          const seen = new Set();
          try {
            const pRes = await fetch(`${base}/profiles`, { signal: AbortSignal.timeout(3000) });
            if (pRes.ok) {
              for (const p of (await pRes.json()) || []) {
                const id = String(p?.id || '').trim();
                if (id && !seen.has(id)) {
                  seen.add(id);
                  voices.push({ id, name: String(p?.name || id).trim(), kind: 'profile', description: p?.description || null });
                }
              }
            }
          } catch {
            // optional
          }
          if (!seen.has('default')) {
            seen.add('default');
            voices.push({ id: 'default', name: 'Active Engine Default', kind: 'builtin', description: 'Active VoiceStudio voice.' });
          }
          try {
            const vRes = await fetch(`${base}/v1/audio/voices`, { signal: AbortSignal.timeout(3000) });
            if (vRes.ok) {
              const payload = await vRes.json();
              for (const v of payload?.voices || []) {
                const id = String(v?.voice_id || v?.id || '').trim();
                if (id && !seen.has(id)) {
                  seen.add(id);
                  voices.push({ id, name: String(v?.name || id).trim(), kind: 'builtin', description: v?.description || null });
                }
              }
            }
          } catch {
            // optional
          }
          sendJson(res, 200, {
            available: true,
            version: health?.version ?? null,
            engine: health?.engine ?? null,
            device: health?.device ?? null,
            baseUrl: base,
            voices,
          });
        } catch {
          sendJson(res, 200, { available: false, baseUrl: base, voices: [] });
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/voicestudio/synthesize') {
        const body = await readJsonBody(req);
        const base = String(body.baseUrl || 'http://127.0.0.1:3900').replace(/\/$/, '');
        if (!isLocalHttpUrl(base)) {
          sendJson(res, 400, { error: 'VoiceStudio URL must be localhost/127.0.0.1.' });
          return;
        }
        const upstream = await fetch(`${base}/v1/audio/speech`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: body.text || '',
            voice: body.voice || 'default',
            response_format: 'wav',
            speed: body.speed ?? 1.0,
          }),
        });
        if (!upstream.ok) {
          sendJson(res, upstream.status, { error: await upstream.text().catch(() => 'VoiceStudio error') });
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
        res.end(buf);
        return;
      }

      sendJson(res, 404, { error: `Unknown bridge route: ${url.pathname}` });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  return { server, token: activeToken };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const tokenPath = getCompanionTokenPath();
  const token = loadOrCreateCompanionToken(tokenPath);
  const { server } = createCompanionBridgeServer({ token });
  server.listen(DEFAULT_PORT, '127.0.0.1', () => {
    console.log('');
    console.log('==============================================================');
    console.log(` Graphite Studio Local Companion Bridge v${BRIDGE_VERSION}`);
    console.log('==============================================================');
    console.log(` Listening : http://127.0.0.1:${DEFAULT_PORT} (loopback only)`);
    console.log(' Allowed   : https://sudobot.work, http://localhost:*');
    console.log(` Token file: ${tokenPath} (0600)`);
    console.log('');
    console.log(' Paste this token in Graphite Studio -> Engine Settings -> Local Companion Bridge:');
    console.log(` ${token}`);
    console.log('==============================================================');
    console.log('');
  });
}
