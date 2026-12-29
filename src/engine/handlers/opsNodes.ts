// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (opsNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { formatScheduleBrief, loadCalendarEvents } from '../calendarEngine';
import { extractMeetingMinutes, runKanbanBoard, runRaidMatrix, runSopApprovalGate } from '../proLegalPmEngines';
import { countWords } from '../voiceDnaAnalyzer';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  universalWebhook: universalWebhookHandler,
  googleWorkspace: googleWorkspaceHandler,
  emailClient: emailClientHandler,
  webBrowser: webBrowserHandler,
  officeDoc: officeDocHandler,
  spreadsheetGrid: spreadsheetGridHandler,
  databaseQuery: databaseQueryHandler,
  stickyNote: stickyNoteHandler,
  calendarNode: calendarNodeHandler,
  workTracker: workTrackerHandler,
  invoiceNode: invoiceNodeHandler,
  messagingHub: messagingHubHandler,
  kanbanTaskBoard: kanbanTaskBoardHandler,
  raidRiskMatrix: raidRiskMatrixHandler,
  meetingMinutesExtractor: meetingMinutesExtractorHandler,
  sopApprovalGate: sopApprovalGateHandler,
};

async function universalWebhookHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const payloadText = (incoming['in-payload'] ?? []).join('\n\n');
    const url = String(f.url || '').trim();
    const dryRun = Boolean(f.dryRun ?? true);
    const template = String(f.bodyTemplate || '{"content": "{{INPUT}}"}');
    const renderedBody = template.replaceAll('{{INPUT}}', JSON.stringify(payloadText).slice(1, -1));

    if (dryRun || !url) {
      return {
        primary: `[DRY RUN PAYLOAD -> ${f.servicePreset || 'Custom'} (${f.method || 'POST'} ${url || 'no-url'})]\n${renderedBody}`,
        metrics: { status: 'DRY_RUN' },
      };
    }

    let headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      if (f.headersJson) headers = { ...headers, ...JSON.parse(String(f.headersJson)) };
    } catch {
      // Keep default JSON header
    }

    const resp = await adapter.dispatchWebhook({
      url,
      method: (String(f.method || 'POST').toUpperCase() as 'GET' | 'POST' | 'PUT'),
      headers,
      body: f.method === 'GET' ? undefined : renderedBody,
    });
    return {
      primary: `[HTTP ${resp.status}]\n${resp.body}`,
      metrics: { status: resp.status },
    };
}

async function googleWorkspaceHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const service = String(f.service || 'Google Drive / Docs (Read)');
    const targetId = String(f.targetId || '').trim();
    const subject = String(f.subject || '').trim();
    const dryRun = Boolean(f.dryRun ?? true);
    const incomingPayload = (incoming['in-payload'] ?? []).join('\n\n').trim();
    const token = await adapter.getSecret('google_access_token');

    if (dryRun || !token) {
      const statusNote = token
        ? 'Google OAuth connected (Dry Run enabled - uncheck Dry Run to execute live API call).'
        : 'Google OAuth not signed in yet (Connect in Engine Settings -> Google Workspace, or use Dry Run preview).';
      return {
        primary: `[GOOGLE WORKSPACE PREVIEW - ${service}]\nTarget: ${targetId || '(unspecified)'}\n${subject ? `Subject: ${subject}\n` : ''}Status: ${statusNote}\n${
          incomingPayload ? `\nPayload Preview:\n${incomingPayload.slice(0, 1200)}` : ''
        }`.trim(),
        metrics: { status: token ? 'DRY_RUN' : 'UNAUTH', service },
      };
    }

    const fetchGoogleWithRefresh = async (
      url: string,
      method: 'GET' | 'POST' | 'PUT',
      body?: string
    ) => {
      let currentToken = token;
      let resp = await adapter.dispatchWebhook({
        url,
        method,
        headers: {
          Authorization: `Bearer ${currentToken}`,
          'Content-Type': 'application/json',
        },
        body,
      });
      if (resp.status === 401) {
        const refreshed = await adapter.refreshGoogleAccessToken().catch(() => false);
        if (refreshed) {
          currentToken = (await adapter.getSecret('google_access_token')) || currentToken;
          resp = await adapter.dispatchWebhook({
            url,
            method,
            headers: {
              Authorization: `Bearer ${currentToken}`,
              'Content-Type': 'application/json',
            },
            body,
          });
        }
      }
      return resp;
    };

    if (service.startsWith('Google Drive') && targetId) {
      const resp = await fetchGoogleWithRefresh(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetId)}/export?mimeType=text/plain`,
        'GET'
      );
      return { primary: resp.body, metrics: { status: resp.status, service: 'Drive' } };
    }

    if (service.startsWith('Gmail (Search')) {
      const q = encodeURIComponent(targetId || 'in:inbox');
      const listResp = await fetchGoogleWithRefresh(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${q}&maxResults=5`,
        'GET'
      );
      try {
        const listJson = JSON.parse(listResp.body) as { messages?: Array<{ id: string }> };
        const ids = (listJson.messages ?? []).slice(0, 5).map((m) => m.id);
        const summaries: string[] = [];
        for (const msgId of ids) {
          const msgResp = await fetchGoogleWithRefresh(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msgId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
            'GET'
          );
          if (msgResp.status >= 200 && msgResp.status < 300) {
            const msgData = JSON.parse(msgResp.body) as {
              snippet?: string;
              payload?: { headers?: Array<{ name: string; value: string }> };
            };
            const hdr = (name: string) =>
              msgData.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
            summaries.push(
              `[MSG ${msgId}]\nFrom: ${hdr('From')}\nDate: ${hdr('Date')}\nSubject: ${hdr('Subject')}\nSnippet: ${msgData.snippet || ''}`
            );
          }
        }
        if (summaries.length > 0) {
          return {
            primary: `[GMAIL THREADS (${summaries.length}) - Query: ${targetId || 'in:inbox'}]\n\n${summaries.join('\n\n---\n\n')}`,
            metrics: { status: listResp.status, threads: summaries.length, service: 'Gmail' },
          };
        }
      } catch {
        // Fall back to raw list body
      }
      return { primary: `[GMAIL SEARCH: ${targetId || 'in:inbox'}]\n${listResp.body}`, metrics: { status: listResp.status, service: 'Gmail' } };
    }

    if (service.startsWith('Gmail (Create Draft')) {
      const rawMime = `To: ${targetId}\r\nSubject: ${subject || 'Draft Reply'}\r\nContent-Type: text/plain; charset="UTF-8"\r\n\r\n${incomingPayload}`;
      const encoded = typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(rawMime))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : rawMime;
      const resp = await fetchGoogleWithRefresh(
        'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
        'POST',
        JSON.stringify({ message: { raw: encoded } })
      );
      return { primary: `[GMAIL DRAFT CREATED HTTP ${resp.status}]\n${resp.body}`, metrics: { status: resp.status, service: 'Gmail Draft' } };
    }

    return {
      primary: `[GOOGLE WORKSPACE READY - ${service}]\nTarget: ${targetId}\n${incomingPayload}`,
      metrics: { status: 'READY' },
    };
}

async function emailClientHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const sender = String(f.sender || 'Counterparty').trim();
    const subject = String(f.subject || 'Re: Follow-up').trim();
    const tone = String(f.tone || 'Concise Executive');
    const thread = [
      String(f.incomingThread || '').trim(),
      ...(incoming['in-canon'] ?? []),
      ...(incoming['in-prose'] ?? []),
    ]
      .filter(Boolean)
      .join('\n\n---\n\n');
    const voice = (incoming['in-voice'] ?? []).join('\n\n');
    const objective = String(f.replyObjective || '').trim();

    if (!modelCfg) {
      const draft = [
        `To: ${sender}`,
        `Subject: ${subject}`,
        `Tone: ${tone} (Offline Deterministic Draft)`,
        ``,
        `Hello ${sender.split('@')[0] || 'there'},`,
        ``,
        objective || 'Thank you for your note. Confirming receipt and reviewing the attached items now.',
        ``,
        thread ? `Referenced thread excerpt:\n> ${thread.slice(0, 240).replace(/\n/g, ' ')}` : '',
        ``,
        `Regards,`,
      ]
        .filter(Boolean)
        .join('\n');
      return { primary: draft, secondary: draft, metrics: { words: countWords(draft), mode: 'offline' } };
    }

    const systemPrompt = [
      `You are an executive & legal correspondence assistant inside Graphite Studio.`,
      `Draft a clear, direct email reply in English matching the requested tone (${tone}). Zero fluff or sycophancy.`,
      voice ? `\nVOICE RULES:\n${voice}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const userPrompt = [
      `RECIPIENT: ${sender}`,
      `SUBJECT: ${subject}`,
      objective ? `REPLY OBJECTIVE:\n${objective}` : '',
      thread ? `INCOMING THREAD & CONTEXT:\n${thread}` : '',
      `Output ONLY the ready-to-send email draft (Subject line + body).`,
    ]
      .filter(Boolean)
      .join('\n\n');

    let acc = '';
    const reply = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    return { primary: reply, secondary: reply, metrics: { words: countWords(reply), model: modelCfg.model } };
}

async function webBrowserHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const url = String(f.url || '').trim();
    const manualNotes = String(f.capturedNotes || '').trim();
    let fetched = '';
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      try {
        fetched = await adapter.fetchWebPage(url);
      } catch (err) {
        if (!manualNotes) {
          return {
            primary: `[WEB FETCH NOTE: ${url}]\n${err instanceof Error ? err.message : String(err)}`,
            secondary: '',
            metrics: { status: 'FETCH_FALLBACK' },
          };
        }
      }
    }
    const combined = [fetched, manualNotes].filter(Boolean).join('\n\n---\n\n').trim();
    const primary = `[WEB SOURCE: ${url || 'Inline Extract'}]\n${combined}`;
    return {
      primary,
      secondary: combined,
      metrics: { words: countWords(combined), source: url || 'notes' },
    };
}

async function officeDocHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const incomingText = (incoming['in-prose'] ?? []).join('\n\n').trim();
    const body = incomingText || String(f.bodyText || '').trim();
    const title = String(f.docTitle || 'Untitled Document');
    const docType = String(f.docType || 'Executive Report');
    const canonHeader = `[OFFICE DOCUMENT: ${title} (${docType})]\n${body}`;
    return {
      primary: canonHeader,
      secondary: body,
      metrics: { words: countWords(body), format: 'docx' },
    };
}

async function spreadsheetGridHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const sheetName = String(f.sheetName || 'Ledger Sheet');
    const rawCsv = String(f.csvData || '').trim();
    const lines = rawCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines.map((l) => l.split(',').map((c) => c.trim()));
    const headers = rows[0] ?? [];
    const dataRows = rows.slice(1);

    const colSums: Record<string, number> = {};
    for (let c = 0; c < headers.length; c++) {
      let sum = 0;
      let numCount = 0;
      for (const r of dataRows) {
        const cleaned = (r[c] ?? '').replace(/[$,£€R\s]/g, '');
        if (cleaned !== '' && !Number.isNaN(Number(cleaned))) {
          sum += Number(cleaned);
          numCount++;
        }
      }
      if (numCount > 0) colSums[headers[c]] = Math.round(sum * 100) / 100;
    }

    const totalsLine =
      Object.entries(colSums).length > 0
        ? Object.entries(colSums)
            .map(([k, v]) => `${k}: ${v.toLocaleString()}`)
            .join(' | ')
        : 'No numeric columns detected';

    const mdTable =
      headers.length > 0
        ? [
            `| ${headers.join(' | ')} |`,
            `| ${headers.map(() => '---').join(' | ')} |`,
            ...dataRows.map((r) => `| ${headers.map((_, i) => r[i] ?? '').join(' | ')} |`),
          ].join('\n')
        : rawCsv;

    const summary = `[SPREADSHEET LEDGER: ${sheetName}]\nRows: ${dataRows.length} | Totals -> ${totalsLine}\n\n${mdTable}`;
    return {
      primary: summary,
      secondary: rawCsv,
      metrics: { rows: dataRows.length, cols: headers.length, totals: totalsLine },
    };
}

async function databaseQueryHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const dbPath = String(f.dbPath || '').trim();
    const sql = String(f.sqlQuery || '').trim();
    let jsonOut = String(f.inlineJsonRows || '[]').trim();
    let sourceLabel = 'inline-json';

    if (dbPath && sql) {
      try {
        const live = await adapter.querySqliteReadonly(dbPath, sql);
        if (live && live.trim() && live.trim() !== '[]') {
          jsonOut = live.trim();
          sourceLabel = dbPath;
        }
      } catch (err) {
        return {
          primary: `[DATABASE QUERY ERROR (${dbPath})]\n${err instanceof Error ? err.message : String(err)}`,
          metrics: { status: 'ERROR' },
        };
      }
    }

    let rowCount = 0;
    try {
      const parsed = JSON.parse(jsonOut);
      if (Array.isArray(parsed)) rowCount = parsed.length;
    } catch {
      // Keep raw string
    }

    return {
      primary: `[DATABASE QUERY RESULT (${sourceLabel} - ${rowCount} rows)]\nSQL: ${sql}\n${jsonOut}`,
      secondary: jsonOut,
      metrics: { rows: rowCount, source: sourceLabel },
    };
}

async function stickyNoteHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const body = String(f.body || '').trim();
    return {
      primary: '',
      metrics: { words: countWords(body), noteOnly: true },
    };
}

async function calendarNodeHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const horizon = Math.max(1, Number(f.horizonDays || 30));
    const events = loadCalendarEvents();
    const brief = formatScheduleBrief(events, horizon);
    return {
      primary: brief,
      secondary: JSON.stringify(events, null, 2),
      metrics: { events: events.length, horizonDays: horizon },
    };
}

async function workTrackerHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const clientName = String(f.clientName || 'Client Matter');
    const role = String(f.billingRole || 'Principal');
    const currency = String(f.currency || '$');
    const hourlyRate = Math.max(0, Number(f.hourlyRate || 0));
    const perPageRate = Math.max(0, Number(f.perPageRate || 0));
    const minutes = Math.max(0, Number(f.minutesWorked || 0));

    const incomingProse = (incoming['in-prose'] ?? []).join('\n\n');
    const incomingCanon = (incoming['in-canon'] ?? []).join('\n\n');
    const wiredWords = countWords(`${incomingProse}\n${incomingCanon}`);
    const autoPages = wiredWords > 0 ? Math.max(1, Math.ceil(wiredWords / 250)) : 0;

    let loggedItems: Array<{ date: string; minutes: number; pages: number; description: string }> = [];
    try {
      const parsed = JSON.parse(String(f.timeLogJson || '[]'));
      if (Array.isArray(parsed)) loggedItems = parsed;
    } catch {
      loggedItems = [];
    }
    const loggedMinutes = loggedItems.reduce((acc, it) => acc + Math.max(0, Number(it.minutes) || 0), 0);
    const loggedPages = loggedItems.reduce((acc, it) => acc + Math.max(0, Number(it.pages) || 0), 0);
    const pages = Math.max(autoPages, Math.max(0, Number(f.pagesReviewed || 0))) + loggedPages;
    const totalMinutes = minutes + loggedMinutes;
    // Standard legal 0.1-hour (6-minute) billing increments
    const totalHours = Math.ceil(totalMinutes / 6) / 10;
    const timeAmount = Number((totalHours * hourlyRate).toFixed(2));
    const pageAmount = Number((pages * perPageRate).toFixed(2));
    const grandTotal = Number((timeAmount + pageAmount).toFixed(2));
    const workSummary = String(f.workSummary || 'Document drafting, review, and analysis').trim();
    const timerState = String(f.timerState || 'idle');
    const encryptedSeal = String(f.encryptedSeal || '');

    const payload = {
      kind: 'graphite-work-ledger',
      clientName,
      billingRole: role,
      currency,
      hourlyRate,
      perPageRate,
      minutesWorked: totalMinutes,
      billableHours: totalHours,
      pagesReviewed: pages,
      wiredWords,
      workSummary,
      lineItems: [
        ...(totalHours > 0 && hourlyRate > 0
          ? [{ description: `${role} - ${workSummary} (${totalMinutes} min / ${totalHours.toFixed(1)}h)`, qty: totalHours, unitPrice: hourlyRate, amount: timeAmount }]
          : []),
        ...(pages > 0 && perPageRate > 0
          ? [{ description: `Document review & production (${pages} pages)`, qty: pages, unitPrice: perPageRate, amount: pageAmount }]
          : []),
      ],
      totalAmount: grandTotal,
      loggedSessions: loggedItems,
    };

    const brief = [
      `[WORK & BILLABLE LEDGER: ${clientName}]`,
      `Timekeeper: ${role}`,
      `Time Logged: ${totalMinutes} min (${totalHours.toFixed(1)} billable hrs @ ${currency}${hourlyRate}/hr = ${currency}${timeAmount.toFixed(2)})`,
      `Pages Reviewed / Created: ${pages} (~${wiredWords.toLocaleString()} wired words)${perPageRate > 0 ? ` @ ${currency}${perPageRate}/pg = ${currency}${pageAmount.toFixed(2)}` : ''}`,
      `Work Performed: ${workSummary}`,
      `Timer Status: ${timerState.toUpperCase()}${encryptedSeal ? ` (Encrypted Audit Seal: ${encryptedSeal.slice(0, 16)}...)` : ''}`,
      `Estimated Billable Total: ${currency}${grandTotal.toFixed(2)}`,
    ].join('\n');

    return {
      primary: brief,
      secondary: JSON.stringify(payload, null, 2),
      metrics: {
        minutes: totalMinutes,
        hours: totalHours,
        pages,
        total: `${currency}${grandTotal.toFixed(2)}`,
      },
    };
}

async function invoiceNodeHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const invNum = String(f.invoiceNumber || 'INV-2026-001');
    const issuer = String(f.issuerName || 'Graphite Practice Desk');
    let client = String(f.clientName || '').trim();
    let currency = String(f.currency || '$');
    const dueDate = String(f.dueDate || 'Net 15');
    const taxPct = Math.max(0, Number(f.taxRatePct || 0));
    const paymentNotes = String(f.paymentNotes || '').trim();

    const items: Array<{ description: string; qty: number; unitPrice: number; amount: number }> = [];

    for (const rawPayload of incoming['in-payload'] ?? []) {
      try {
        const parsed = JSON.parse(rawPayload) as {
          kind?: string;
          clientName?: string;
          currency?: string;
          lineItems?: Array<{ description: string; qty: number; unitPrice: number; amount: number }>;
        };
        if (parsed.clientName && !client) client = parsed.clientName;
        if (parsed.currency) currency = parsed.currency;
        if (Array.isArray(parsed.lineItems)) {
          items.push(...parsed.lineItems);
        }
      } catch {
        // Ignore non-JSON payloads
      }
    }

    // Parse optional extra CSV line items (Description, Qty, UnitPrice)
    const extraLines = String(f.extraItemsCsv || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of extraLines) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length >= 3) {
        const qty = Number(parts[1]) || 1;
        const unitPrice = Number(parts[2]) || 0;
        items.push({
          description: parts[0],
          qty,
          unitPrice,
          amount: Number((qty * unitPrice).toFixed(2)),
        });
      }
    }

    const subtotal = Number(items.reduce((s, it) => s + it.amount, 0).toFixed(2));
    const taxAmount = Number(((subtotal * taxPct) / 100).toFixed(2));
    const total = Number((subtotal + taxAmount).toFixed(2));
    const dateStr = new Date().toISOString().slice(0, 10);

    const tableRows =
      items.length > 0
        ? items
            .map(
              (it) =>
                `| ${it.description} | ${it.qty} | ${currency}${it.unitPrice.toFixed(2)} | ${currency}${it.amount.toFixed(2)} |`
            )
            .join('\n')
        : `| Professional Services (wire a Work Tracker node for itemized hours & pages) | 1 | ${currency}0.00 | ${currency}0.00 |`;

    const invoiceMd = [
      `# INVOICE ${invNum}`,
      ``,
      `**From:** ${issuer}`,
      `**Bill To:** ${client || 'Client Name'}`,
      `**Issue Date:** ${dateStr} | **Terms / Due:** ${dueDate}`,
      ``,
      `| Description | Qty | Unit Rate | Amount |`,
      `| --- | ---: | ---: | ---: |`,
      tableRows,
      ``,
      `**Subtotal:** ${currency}${subtotal.toFixed(2)}`,
      ...(taxPct > 0 ? [`**Tax (${taxPct}%):** ${currency}${taxAmount.toFixed(2)}`] : []),
      `**TOTAL DUE:** ${currency}${total.toFixed(2)}`,
      ``,
      paymentNotes ? `> ${paymentNotes}` : '',
    ]
      .filter((l) => l !== '')
      .join('\n');

    return {
      primary: invoiceMd,
      secondary: JSON.stringify(
        { invoiceNumber: invNum, issuer, client, date: dateStr, dueDate, currency, subtotal, taxAmount, total, items },
        null,
        2
      ),
      metrics: {
        items: items.length,
        total: `${currency}${total.toFixed(2)}`,
      },
    };
}

async function messagingHubHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const platform = String(f.platform || 'Discord Webhook');
    const url = String(f.endpointUrl || '').trim();
    const channel = String(f.recipientOrChannel || '#general').trim();
    const fromNumber = String(f.senderNumber || '').trim();
    const tokenRef = String(f.authTokenRef || '').trim();
    const dryRun = Boolean(f.dryRun);
    const wiredText = [
      ...(incoming['in-prose'] ?? []),
      ...(incoming['in-canon'] ?? []),
      ...(incoming['in-payload'] ?? []),
    ]
      .filter(Boolean)
      .join('\n\n')
      .trim();
    const template = String(f.messageTemplate || '{{INPUT}}');
    const messageText = template.includes('{{INPUT}}')
      ? template.replaceAll('{{INPUT}}', wiredText || '(no upstream content wired)')
      : `${template}${wiredText ? `\n\n${wiredText}` : ''}`;

    // SECURITY: Never read raw tokens from node fields; only resolve secret key references via adapter.getSecret()
    const looksLikeRawSecret =
      /^(?:Bearer\s+|sk-|xox[bpa]-|ghp_|EAA|AC[0-9a-f]{32}:|\d{8,}:[A-Za-z0-9_-]{20,})/i.test(tokenRef) ||
      tokenRef.length > 64;
    if (looksLikeRawSecret) {
      throw new Error(
        'Security Guard: Do not paste raw API tokens into the Messaging Hub node field. Store the token in Engine Secrets under a short key name (e.g. "slack_bot_token" or "twilio_credentials") and enter only that key name here.'
      );
    }
    const resolvedSecret = tokenRef ? (await adapter.getSecret(tokenRef))?.trim() || '' : '';

    // Build platform-appropriate body & headers (Twilio uses Basic Auth + application/x-www-form-urlencoded)
    const isTwilio = platform.startsWith('Twilio');
    const headers: Record<string, string> = {};
    let bodyPayload = '';

    if (isTwilio) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      if (resolvedSecret) {
        const b64 = typeof btoa === 'function' ? btoa(resolvedSecret) : Buffer.from(resolvedSecret).toString('base64');
        headers.Authorization = `Basic ${b64}`;
      }
      const params = new URLSearchParams();
      params.set('To', channel);
      if (fromNumber) params.set('From', fromNumber);
      params.set('Body', messageText);
      bodyPayload = params.toString();
    } else {
      headers['Content-Type'] = 'application/json';
      if (resolvedSecret) {
        headers.Authorization = resolvedSecret.startsWith('Bearer ') ? resolvedSecret : `Bearer ${resolvedSecret}`;
      }
      let bodyObj: Record<string, unknown> = { content: messageText };
      if (platform.startsWith('Slack') || platform.startsWith('Microsoft Teams')) {
        bodyObj = { text: messageText, channel };
      } else if (platform.startsWith('Telegram')) {
        bodyObj = { chat_id: channel, text: messageText };
      } else if (platform.startsWith('WhatsApp')) {
        bodyObj = { messaging_product: 'whatsapp', to: channel, type: 'text', text: { body: messageText } };
      } else if (platform.startsWith('Signal')) {
        bodyObj = { message: messageText, recipients: [channel] };
      } else if (platform.startsWith('Matrix')) {
        bodyObj = { msgtype: 'm.text', body: messageText };
      }
      bodyPayload = JSON.stringify(bodyObj, null, 2);
    }

    if (dryRun || !url) {
      const preview = [
        `[MESSAGING DRY RUN - ${platform}]`,
        `Target: ${url || '(set Webhook / Bot API URL)'} | Channel: ${channel}`,
        `Secret Ref: ${tokenRef || '(none)'} -> ${resolvedSecret ? 'Resolved via OS Keyring/Secrets' : 'Not set'}`,
        `Content-Type: ${headers['Content-Type']}`,
        `Payload:\n${bodyPayload}`,
      ].join('\n');
      return {
        primary: preview,
        secondary: messageText,
        metrics: { platform, dryRun: true, chars: messageText.length, secretResolved: Boolean(resolvedSecret) },
      };
    }

    const res = await adapter.dispatchWebhook({
      url,
      method: 'POST',
      headers,
      body: bodyPayload,
    });
    return {
      primary: `SENT via ${platform} -> HTTP ${res.status}\n${res.body.slice(0, 600)}`,
      secondary: messageText,
      metrics: { platform, status: res.status, chars: messageText.length },
    };
}

async function kanbanTaskBoardHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const raw = [...(incoming['in-canon'] ?? []), ...(incoming['in-prose'] ?? []), String(f.tasksList || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const res = runKanbanBoard(raw, String(f.sprintName || 'Current Sprint'), Number(f.capacityHours ?? 40) || 40);
    return {
      primary: res.report,
      secondary: res.calendarEventsJson,
      metrics: {
        tasks: res.tasks.length,
        donePct: res.donePct,
        blocked: res.blockedCount,
        hours: res.totalHours,
      },
    };
}

async function raidRiskMatrixHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const raw = [...(incoming['in-canon'] ?? []), ...(incoming['in-prose'] ?? []), String(f.raidEntries || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const res = runRaidMatrix(raw, String(f.projectName || 'Project Delivery'));
    return {
      primary: res.report,
      secondary: res.report,
      metrics: { items: res.items.length, critical: res.criticalCount },
    };
}

async function meetingMinutesExtractorHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const raw = [...(incoming['in-prose'] ?? []), ...(incoming['in-canon'] ?? []), String(f.rawTranscript || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const det = extractMeetingMinutes(raw, String(f.meetingTitle || 'Project Sync'));
    return {
      primary: det.report,
      secondary: det.kanbanLines || det.report,
      metrics: { decisions: det.decisions.length, actions: det.actions.length, questions: det.questions.length },
    };
}

async function sopApprovalGateHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const deliverable = [...(incoming['in-prose'] ?? []), ...(incoming['in-audit'] ?? [])]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const res = runSopApprovalGate(
      String(f.checklist || ''),
      deliverable,
      String(f.reviewerName || 'Approver')
    );
    return {
      primary: res.report,
      secondary: res.passed ? deliverable : `[BLOCKED BY SOP GATE]\n${res.report}`,
      metrics: {
        passed: res.passed,
        verified: res.checkedCount,
        total: res.totalCount,
        digest: res.auditHash,
      },
      blocked: !res.passed,
    };
}

