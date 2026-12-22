#!/usr/bin/env node
/**
 * ProseGraph Studio Agent CLI Bridge
 * Enables Antigravity, Claude Code, OpenCode, and Hermes Agent to control a live
 * ProseGraph Studio Desktop instance (http://127.0.0.1:1429) with full canvas,
 * Zero-AI Slop Gate, Voice DNA, Chat Architect, and Hermes Memory access.
 */

const BRIDGE_URL = process.env.PROSEGRAPH_BRIDGE_URL || 'http://127.0.0.1:1429';
const [, , cmd, ...args] = process.argv;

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

async function callBridge(method, path, body) {
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text, status: res.status };
  }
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
    console.error(`Could not reach ProseGraph Desktop Agent Bridge at ${BRIDGE_URL}.`);
    console.error(`Start the desktop app first: cd /mnt/q/Projects/prosegraph-studio && npm run tauri dev`);
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

void main();
