import { countWords } from './voiceDnaAnalyzer';

export interface ImportedDocument {
  filename: string;
  title: string;
  format: 'md' | 'txt' | 'fountain' | 'docx' | 'pdf' | 'json';
  content: string;
  wordCount: number;
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is unavailable in this runtime.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(compressed as BufferSource);
  await writer.close();
  const chunks: Uint8Array[] = [];
  const reader = ds.readable.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function inflateZlibBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is unavailable in this runtime.');
  }
  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  await writer.write(compressed as BufferSource);
  await writer.close();
  const chunks: Uint8Array[] = [];
  const reader = ds.readable.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

/**
 * Pure TypeScript .docx extractor (reads ZIP Central Directory / Local File Headers
 * and extracts paragraphs from word/document.xml with zero external dependencies).
 */
export async function extractDocxFromBytes(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (PK\x05\x06) to handle data descriptors cleanly
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  let xmlBytes: Uint8Array | null = null;

  if (eocdOffset >= 0) {
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    let pos = cdOffset;
    const end = Math.min(bytes.length, cdOffset + cdSize);

    while (pos + 46 <= end) {
      if (
        bytes[pos] !== 0x50 ||
        bytes[pos + 1] !== 0x4b ||
        bytes[pos + 2] !== 0x01 ||
        bytes[pos + 3] !== 0x02
      ) {
        break;
      }
      const method = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const localHeaderOffset = view.getUint32(pos + 42, true);
      const entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));

      if (entryName === 'word/document.xml') {
        const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
        const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
        const payload = bytes.subarray(dataStart, dataStart + compSize);
        xmlBytes = method === 0 ? payload : method === 8 ? await inflateRawBytes(payload) : null;
        break;
      }

      pos += 46 + nameLen + extraLen + commentLen;
    }
  }

  if (!xmlBytes) {
    throw new Error('Could not locate word/document.xml inside .docx archive.');
  }

  const xml = decoder.decode(xmlBytes);
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  for (const pXml of pMatches) {
    const runs: string[] = [];
    const tokenRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(pXml)) !== null) {
      if (m[1] !== undefined) runs.push(decodeXmlEntities(m[1]));
      else if (m[0].startsWith('<w:tab')) runs.push('\t');
      else runs.push('\n');
    }
    const line = runs.join('').trim();
    if (line) paragraphs.push(line);
  }

  return paragraphs.join('\n\n').trim();
}

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_m, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextOperatorsFromPdfStream(streamText: string): string[] {
  const lines: string[] = [];
  const btBlocks = streamText.match(/BT[\s\S]*?ET/g) ?? [streamText];
  for (const block of btBlocks) {
    const pieces: string[] = [];
    // Handle both (text) Tj and [(text) -20 (more)] TJ
    const opRegex = /\((?:\\.|[^\\)])*\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let m: RegExpExecArray | null;
    while ((m = opRegex.exec(block)) !== null) {
      if (m[1] !== undefined) {
        const inner = m[1].match(/\((?:\\.|[^\\)])*\)/g) ?? [];
        for (const lit of inner) {
          pieces.push(unescapePdfString(lit.slice(1, -1)));
        }
      } else {
        const lit = m[0].match(/\((?:\\.|[^\\)])*\)/);
        if (lit) pieces.push(unescapePdfString(lit[0].slice(1, -1)));
      }
    }
    const joined = pieces.join('').replace(/\s+/g, ' ').trim();
    if (joined) lines.push(joined);
  }
  return lines;
}

/**
 * Pure TypeScript PDF text extractor supporting uncompressed and FlateDecode text streams.
 */
export async function extractPdfFromBytes(bytes: Uint8Array): Promise<string> {
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [];

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin1)) !== null) {
    const headerSlice = latin1.slice(Math.max(0, match.index - 240), match.index);
    const startOffset = match.index + match[0].indexOf('\n') + 1;
    const rawStr = match[1];
    const endOffset = startOffset + rawStr.length;
    const rawSlice = bytes.subarray(startOffset, endOffset);

    let decodedText = '';
    if (/\/FlateDecode\b/.test(headerSlice)) {
      try {
        const inflated = await inflateZlibBytes(rawSlice);
        decodedText = new TextDecoder('latin1').decode(inflated);
      } catch {
        continue;
      }
    } else {
      decodedText = rawStr;
    }

    if (decodedText.includes('Tj') || decodedText.includes('TJ')) {
      collected.push(...extractTextOperatorsFromPdfStream(decodedText));
    }
  }

  const text = collected.join('\n\n').trim();
  if (!text) {
    throw new Error(
      'No extractable text layer found in this PDF (it may be scanned images or custom CID fonts). Convert to .md/.txt/.docx or open via Project Folder.'
    );
  }
  return text;
}

export async function extractDocumentFromFile(file: File): Promise<ImportedDocument> {
  const lower = file.name.toLowerCase();
  const title = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Imported Draft';

  let format: ImportedDocument['format'] = 'txt';
  let content = '';

  if (lower.endsWith('.docx')) {
    format = 'docx';
    const buf = new Uint8Array(await file.arrayBuffer());
    content = await extractDocxFromBytes(buf);
  } else if (lower.endsWith('.pdf')) {
    format = 'pdf';
    const buf = new Uint8Array(await file.arrayBuffer());
    content = await extractPdfFromBytes(buf);
  } else if (lower.endsWith('.fountain')) {
    format = 'fountain';
    content = await file.text();
  } else if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    format = 'md';
    content = await file.text();
  } else if (lower.endsWith('.json')) {
    format = 'json';
    content = await file.text();
  } else {
    format = 'txt';
    content = await file.text();
  }

  return {
    filename: file.name,
    title,
    format,
    content: content.trim(),
    wordCount: countWords(content),
  };
}
