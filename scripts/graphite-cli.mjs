#!/usr/bin/env node
/**
 * Graphite Studio Agent CLI Bridge
 * Enables Antigravity, Claude Code, OpenCode, and Hermes Agent to control a live
 * Graphite Studio Desktop instance (http://127.0.0.1:1429) with full canvas,
 * Zero-AI Slop Gate, Voice DNA, Chat Architect, and Hermes Memory access.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BRIDGE_URL = process.env.GRAPHITE_BRIDGE_URL || 'http://127.0.0.1:1429';
const [, , cmd, ...args] = process.argv;

/**
 * The bridge authenticates /state and /action with a Bearer token written at first launch.
 * The CLI used to send no header at all, so every automated caller failed with a 401 the moment
 * the bridge was hardened. Resolve the token the same way the app writes it: explicit env var
 * first (useful for CI), then the app config dir.
 */
function resolveBridgeToken() {
  if (process.env.GRAPHITE_BRIDGE_TOKEN) return process.env.GRAPHITE_BRIDGE_TOKEN.trim();
  const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  const candidates = [
    path.join(configHome, 'studio.graphite.desktop', 'bridge_token'),
    path.join(configHome, 'graphite-studio', 'bridge_token'),
  ];
  for (const candidate of candidates) {
    try {
      const token = fs.readFileSync(candidate, 'utf8').trim();
      if (token) return token;
    } catch {
      /* try the next location */
    }
  }
  return null;
}

async function callBridge(method, path, body) {
  const token = resolveBridgeToken();
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text, status: res.status };
  }
}

function printHelp() {
  console.log(`Graphite Studio Agent CLI (Bridge: ${BRIDGE_URL})

Usage:
  npm run cli -- health
  npm run cli -- state
  npm run cli -- presets
  npm run cli -- load <preset-id>
  npm run cli -- clear
  npm run cli -- tidy
  npm run cli -- add <nodeType> [title]
  npm run cli -- engine <provider> <model> [effort]
  npm run cli -- chat "<message>"
  npm run cli -- run
  npm run cli -- memory <category> "<fact>"
  npm run cli -- action <actionName> '<jsonPayload>'
`);
}

async function main() {
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return;
  }

  try {
    let out;
    if (cmd === 'health') {
      out = await callBridge('GET', '/health');
    } else if (cmd === 'state') {
      out = await callBridge('GET', '/state');
    } else if (cmd === 'presets') {
      out = await callBridge('POST', '/action', { action: 'list_presets' });
    } else if (cmd === 'load') {
      out = await callBridge('POST', '/action', { action: 'load_preset', payload: { presetId: args[0] } });
    } else if (cmd === 'clear') {
      out = await callBridge('POST', '/action', { action: 'clear_graph' });
    } else if (cmd === 'tidy') {
      out = await callBridge('POST', '/action', { action: 'tidy_layout' });
    } else if (cmd === 'add') {
      out = await callBridge('POST', '/action', {
        action: 'add_node',
        payload: { nodeType: args[0], title: args.slice(1).join(' ') || undefined },
      });
    } else if (cmd === 'engine') {
      out = await callBridge('POST', '/action', {
        action: 'set_engine',
        payload: { provider: args[0], model: args[1], effort: args[2] || 'medium' },
      });
    } else if (cmd === 'chat') {
      out = await callBridge('POST', '/action', {
        action: 'chat_send',
        payload: { message: args.join(' ') },
      });
    } else if (cmd === 'run') {
      out = await callBridge('POST', '/action', { action: 'run_pipeline', payload: { forceRerun: true } });
    } else if (cmd === 'memory') {
      out = await callBridge('POST', '/action', {
        action: 'add_memory',
        payload: { category: args[0] || 'preference', fact: args.slice(1).join(' ') },
      });
    } else if (cmd === 'action') {
      const payload = args[1] ? JSON.parse(args[1]) : {};
      out = await callBridge('POST', '/action', { action: args[0], payload });
    } else {
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      process.exit(1);
    }
    console.log(JSON.stringify(out, null, 2));
  } catch (err) {
    console.error(`Could not reach Graphite Studio Desktop Agent Bridge at ${BRIDGE_URL}.`);
    console.error(`Start the desktop app first: npm run tauri dev`);
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

void main();
