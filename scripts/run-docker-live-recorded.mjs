#!/usr/bin/env node
/**
 * Opens Graphite Studio's clean isolated Docker container (http://127.0.0.1:4173/)
 * visibly on the user's screen in a brand-new temporary Chromium profile, records
 * the entire test run to MP4 via CDP Page.startScreencast + ffmpeg, executes the
 * full "The Philosophy of Writing" pipeline live on screen, and saves the complete
 * .graphite.json snapshot + .md essay + .summary.json into docs/showcase/.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const modelName = process.argv[2];
const slug = process.argv[3];
const keepWindowOpen = process.argv.includes('--keep-open');
if (!modelName || !slug) {
  console.error('Usage: node scripts/run-docker-live-recorded.mjs <ollama-model> <slug> [--keep-open]');
  process.exit(1);
}

const DOCKER_URL = 'http://127.0.0.1:4173';
const OLLAMA_PROXY_URL = `${DOCKER_URL}/ollama`;
const CDP_PORT = 9229;
const OUT_DIR = resolve('/mnt/q/Projects/prosegraph-studio/docs/showcase');
mkdirSync(OUT_DIR, { recursive: true });

// Verify clean Docker container & model availability first
const tagsResp = await fetch(`${OLLAMA_PROXY_URL}/api/tags`);
if (!tagsResp.ok) throw new Error(`Docker Ollama proxy error: HTTP ${tagsResp.status}`);
const tagsData = await tagsResp.json();
const availableModels = (tagsData.models || []).map((m) => m.name);
if (!availableModels.includes(modelName)) {
  throw new Error(`Model "${modelName}" not found in Ollama. Available: ${availableModels.join(', ')}`);
}

const profileDir = mkdtempSync(join(tmpdir(), 'graphite-docker-clean-'));
const framesDir = mkdtempSync(join(tmpdir(), 'graphite-docker-frames-'));

const chromeArgs = [
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${profileDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-popup-blocking',
  '--window-size=1440,900',
  '--window-position=80,50',
  '--new-window',
  `${DOCKER_URL}/`,
];

console.log(`[LIVE DOCKER] Launching visible clean Chromium -> ${DOCKER_URL}/ for model "${modelName}"...`);
const chrome = spawn('/usr/bin/chromium', chromeArgs, {
  stdio: 'ignore',
  env: { ...process.env },
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForPageTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && t.url.startsWith(DOCKER_URL));
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {
      // Wait for Chromium CDP startup
    }
    await sleep(300);
  }
  throw new Error('Timed out waiting for Chromium CDP target.');
}

const wsUrl = await waitForPageTarget();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let nextId = 1;
const pending = new Map();
const frameRecords = [];

ws.addEventListener('message', (evt) => {
  const msg = JSON.parse(String(evt.data));
  if (msg.id && pending.has(msg.id)) {
    const { resolve: res, reject: rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
    else res(msg.result);
  } else if (msg.method === 'Page.screencastFrame') {
    const { data, sessionId, metadata } = msg.params;
    const idx = frameRecords.length;
    const fpath = join(framesDir, `frame_${String(idx).padStart(6, '0')}.jpg`);
    writeFileSync(fpath, Buffer.from(data, 'base64'));
    frameRecords.push({ path: fpath, ts: metadata?.timestamp ?? Date.now() / 1000 });
    ws.send(JSON.stringify({ id: nextId++, method: 'Page.screencastFrameAck', params: { sessionId } }));
  }
});

function cdp(method, params = {}) {
  const id = nextId++;
  return new Promise((res, rej) => {
    pending.set(id, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const r = await cdp('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) {
    throw new Error(`Page eval error: ${JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text)}`);
  }
  return r.result?.value;
}

try {
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Page.bringToFront');

  // Wait for React app & window.__GRAPHITE_API__ to initialise
  for (let i = 0; i < 40; i++) {
    const ready = await evalJs(`Boolean(window.__GRAPHITE_API__)`);
    if (ready) break;
    await sleep(250);
  }

  // Start continuous screencast recording
  await cdp('Page.startScreencast', {
    format: 'jpeg',
    quality: 84,
    maxWidth: 1440,
    maxHeight: 900,
    everyNthFrame: 1,
  });
  console.log('[RECORDING] Live CDP screencast started.');
  await sleep(1200);

  // Brief on-screen verification of Beta Upload Lock in Marketplace
  await evalJs(`
    (() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const studioBtn = buttons.find(b => b.textContent?.trim() === 'Studio');
      studioBtn?.click();
    })()
  `);
  await sleep(500);
  await evalJs(`
    (() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const mktBtn = buttons.find(b => b.textContent?.includes('Marketplace'));
      mktBtn?.click();
    })()
  `);
  await sleep(1400);
  const uploadLockVisible = await evalJs(`document.body.innerText.includes('Uploads Locked in Beta')`);
  console.log(`[CHECK] Marketplace Beta Upload Lock visible on clean Docker install: ${uploadLockVisible}`);
  await evalJs(`document.querySelector('button[aria-label="Close marketplace"]')?.click()`);
  await sleep(500);

  // Load clean-slate 10-node Philosophy of Writing graph & point Engine to clean Docker Ollama proxy
  const loaded = await evalJs(`
    (async () => {
      const tpl = await (await fetch('/philosophy-template.json')).json();
      const api = window.__GRAPHITE_API__;
      await api.executeAction('clear_graph');
      await api.executeAction('set_engine', {
        provider: 'ollama',
        baseUrl: '${OLLAMA_PROXY_URL}',
        model: ${JSON.stringify(modelName)},
        temperature: 0.65,
        effort: 'medium'
      });
      const idMap = {};
      for (const n of tpl.nodes) {
        const title = n.data.nodeType === 'aiSynthesizer' ? ${JSON.stringify(`Essay Drafter (${modelName})`)} : n.data.title;
        const fields = { ...n.data.fields };
        if (n.data.nodeType === 'manuscriptStudio') {
          fields.author = ${JSON.stringify(`Graphite Studio (${modelName}) [Clean Docker]`)};
        }
        const res = await api.executeAction('add_node', { nodeType: n.data.nodeType, title, fields });
        idMap[n.id] = res.nodeId;
      }
      for (const e of tpl.edges) {
        if (idMap[e.source] && idMap[e.target]) {
          await api.executeAction('connect_edge', {
            source: idMap[e.source],
            sourceHandle: e.sourceHandle,
            target: idMap[e.target],
            targetHandle: e.targetHandle,
            portType: e.data.portType
          });
        }
      }
      await api.executeAction('tidy_layout');
      return Object.keys(idMap).length;
    })()
  `);
  console.log(`[CANVAS] Loaded ${loaded} clean-slate wired nodes for "${modelName}".`);

  // Close left Node Palette drawer & Fit View so the full 10-node graph is clearly visible on screen
  await sleep(600);
  await evalJs(`
    (() => {
      document.querySelector('button[title="Close sidebar"]')?.click();
      setTimeout(() => {
        document.querySelector('.react-flow__controls-fitview')?.click();
      }, 300);
    })()
  `);
  await sleep(1400);

  // Click Queue Graph LIVE ON SCREEN!
  const t0 = Date.now();
  await evalJs(`
    (() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Queue Graph'));
      btn?.click();
    })()
  `);
  console.log(`[RUN] Clicked "Queue Graph" live on screen for "${modelName}"...`);

  // Wait while pipeline runs visibly on screen (periodic tiny repaint ping keeps screencast frames fresh)
  let lastLog = '';
  for (let i = 0; i < 400; i++) {
    await sleep(2000);
    const st = await evalJs(`
      (() => {
        const s = window.__GRAPHITE_API__.getState();
        const running = s.nodes.filter(n => n.status === 'running').map(n => n.nodeType + ':' + (n.output?.length || 0));
        const done = s.nodes.filter(n => n.status === 'done').length;
        const err = s.nodes.filter(n => n.status === 'error').map(n => n.nodeType);
        return { isRunning: s.isRunning, running, done, total: s.nodes.length, err };
      })()
    `);
    const summaryLine = `done=${st.done}/${st.total} running=[${st.running.join(',')}] err=[${st.err.join(',')}]`;
    if (summaryLine !== lastLog) {
      console.log(`  [${((Date.now() - t0) / 1000).toFixed(0)}s] ${summaryLine}`);
      lastLog = summaryLine;
    }
    if (!st.isRunning && st.done >= 6) break;
  }

  const totalSec = Number(((Date.now() - t0) / 1000).toFixed(1));
  await sleep(1500);

  // Open Zen Focus Editor briefly on screen so the finished essay is shown in the recording
  await evalJs(`
    (() => {
      const msCard = document.querySelector('[data-node-type="manuscriptStudio"]');
      const zenBtn = msCard ? Array.from(msCard.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Zen') : null;
      zenBtn?.click();
    })()
  `);
  await sleep(3500);
  await evalJs(`
    (() => {
      const closeBtn = document.querySelector('button[aria-label="Close zen editor"]') ||
        Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Exit Zen'));
      closeBtn?.click();
    })()
  `);
  await sleep(1000);

  // Extract full snapshot directly from the live clean Docker app
  const liveState = await evalJs(`window.__GRAPHITE_API__.getState()`);

  await cdp('Page.stopScreencast');

  // Assemble clean snapshot bundle + essay + telemetry summary
  const snapshotBundle = {
    format: 'graphite-project',
    version: 1,
    savedAt: new Date().toISOString(),
    projectTitle: `The Philosophy of Writing (${modelName})`,
    activePresetId: null,
    nodes: liveState.nodes.map((n, idx) => ({
      id: n.id,
      type: 'proseNode',
      position: { x: (idx % 5) * 400 + 60, y: Math.floor(idx / 5) * 360 + 60 },
      data: {
        nodeType: n.nodeType,
        title: n.title,
        fields: n.fields,
        output: n.output,
        status: n.status,
        metrics: n.metrics,
      },
    })),
    edges: liveState.edges,
    savedMemoryBanks: [],
  };

  const draftNode = liveState.nodes.find((n) => n.nodeType === 'aiSynthesizer');
  const gateNode = liveState.nodes.find((n) => n.nodeType === 'slopGate');
  const auditNode = liveState.nodes.find((n) => n.nodeType === 'hostileAuditor');
  const rewriteNode = liveState.nodes.find((n) => n.nodeType === 'surgicalRewriter');
  const msNode = liveState.nodes.find((n) => n.nodeType === 'manuscriptStudio');
  const finalProse = String(msNode?.output || draftNode?.output || '').trim();
  const countW = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

  const snapshotPath = resolve(OUT_DIR, `the_philosophy_of_writing_${slug}.graphite.json`);
  const essayPath = resolve(OUT_DIR, `the_philosophy_of_writing_${slug}.md`);
  const summaryPath = resolve(OUT_DIR, `the_philosophy_of_writing_${slug}.summary.json`);
  const videoPath = resolve(OUT_DIR, `docker_${slug}_recording.mp4`);

  writeFileSync(snapshotPath, JSON.stringify(snapshotBundle, null, 2), 'utf-8');
  writeFileSync(essayPath, finalProse + '\n', 'utf-8');

  // Encode MP4 recording with accurate frame durations using ffmpeg concat demuxer
  if (frameRecords.length > 0) {
    const concatPath = join(framesDir, 'frames.txt');
    const lines = [];
    for (let i = 0; i < frameRecords.length; i++) {
      const cur = frameRecords[i];
      const next = frameRecords[i + 1];
      let dur = next ? Math.max(0.05, Math.min(2.5, next.ts - cur.ts)) : 1.0;
      lines.push(`file '${cur.path.replace(/'/g, "'\\''")}'`);
      lines.push(`duration ${dur.toFixed(3)}`);
    }
    lines.push(`file '${frameRecords[frameRecords.length - 1].path.replace(/'/g, "'\\''")}'`);
    writeFileSync(concatPath, lines.join('\n'), 'utf-8');

    await new Promise((res, rej) => {
      const ff = spawn(
        '/usr/bin/ffmpeg',
        [
          '-y',
          '-f', 'concat',
          '-safe', '0',
          '-i', concatPath,
          '-fps_mode', 'vfr',
          '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-preset', 'fast',
          '-crf', '23',
          '-movflags', '+faststart',
          videoPath,
        ],
        { stdio: 'pipe' }
      );
      let errOut = '';
      ff.stderr.on('data', (d) => (errOut += d.toString()));
      ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${errOut.slice(-400)}`))));
    });
    console.log(`[RECORDING] Saved MP4 video (${frameRecords.length} keyframes) -> ${videoPath}`);
  }

  const summary = {
    model: modelName,
    slug,
    environment: 'Clean Isolated Docker Container LIVE ON SCREEN (graphite-studio:0.9.0-beta -> http://127.0.0.1:4173)',
    uploadLockVerifiedOnScreen: uploadLockVisible,
    totalSec,
    draftWords: countW(String(draftNode?.output || '')),
    draftSlopScore: Number(gateNode?.metrics?.score ?? -1),
    draftSlopPassed: Boolean(gateNode?.metrics?.passed),
    draftSlopViolations: Number(gateNode?.metrics?.violations ?? 0),
    draftSlopReport: String(gateNode?.output || ''),
    auditorOutput: String(auditNode?.output || ''),
    rewriterStatus: rewriteNode?.status || 'unknown',
    finalWords: countW(finalProse),
    snapshotPath,
    essayPath,
    videoPath: existsSync(videoPath) ? videoPath : null,
    capturedFrames: frameRecords.length,
  };
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf-8');

  console.log('\n=== LIVE RECORDED DOCKER BENCHMARK COMPLETE ===');
  console.log(
    JSON.stringify(
      {
        model: summary.model,
        totalSec: summary.totalSec,
        draftWords: summary.draftWords,
        draftSlopScore: summary.draftSlopScore,
        finalWords: summary.finalWords,
        rewriterStatus: summary.rewriterStatus,
        videoPath: summary.videoPath,
        snapshotPath: summary.snapshotPath,
      },
      null,
      2
    )
  );
} finally {
  ws.close();
  if (!keepWindowOpen) {
    chrome.kill('SIGTERM');
    await sleep(400);
    rmSync(profileDir, { recursive: true, force: true });
  }
  rmSync(framesDir, { recursive: true, force: true });
}
