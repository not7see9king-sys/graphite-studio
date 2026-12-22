/**
 * Pure TypeScript OpenXML .xlsx (Excel) generator & reader with zero external dependencies.
 * Generates a valid ZIP OpenXML workbook with numeric cells and a SUM totals row.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colLetter(idx: number): string {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildStoredZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = encoder.encode(f.name);
    const dataBytes = encoder.encode(f.content);
    const crc = crc32(dataBytes);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + dataBytes.length;
  }

  const cdSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const p of [...localParts, ...centralParts, eocd]) {
    out.set(p, cursor);
    cursor += p.length;
  }
  return out;
}

/**
 * Generates an OpenXML .xlsx Excel workbook from CSV text, including a dynamic SUM row.
 */
export function buildXlsxBytes(sheetName: string, csvData: string): Uint8Array {
  const safeSheet = (sheetName || 'Ledger').replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Ledger';
  const rows = csvData
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(',').map((c) => c.trim()));

  const numericCols = new Set<number>();
  const rowXml: string[] = [];

  rows.forEach((cols, rIdx) => {
    const rowNum = rIdx + 1;
    const cellsXml = cols
      .map((val, cIdx) => {
        const ref = `${colLetter(cIdx)}${rowNum}`;
        const cleaned = val.replace(/[$,£€R\s]/g, '');
        if (rIdx > 0 && cleaned !== '' && !Number.isNaN(Number(cleaned))) {
          numericCols.add(cIdx);
          return `<c r="${ref}"><v>${Number(cleaned)}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
      })
      .join('');
    rowXml.push(`<row r="${rowNum}">${cellsXml}</row>`);
  });

  // Append Excel SUM formula row when numeric columns exist
  if (rows.length >= 2 && numericCols.size > 0) {
    const sumRowNum = rows.length + 1;
    const maxCols = rows[0].length;
    const cells: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      const col = colLetter(c);
      const ref = `${col}${sumRowNum}`;
      if (c === 0 && !numericCols.has(0)) {
        cells.push(`<c r="${ref}" t="inlineStr"><is><t>TOTAL</t></is></c>`);
      } else if (numericCols.has(c)) {
        cells.push(`<c r="${ref}"><f>SUM(${col}2:${col}${rows.length})</f></c>`);
      }
    }
    rowXml.push(`<row r="${sumRowNum}">${cells.join('')}</row>`);
  }

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXml.join('')}</sheetData>
</worksheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${escapeXml(safeSheet)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  return buildStoredZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter();
  await w.write(data as BufferSource);
  await w.close();
  const chunks: Uint8Array[] = [];
  const r = ds.readable.getReader();
  while (true) {
    const { value, done } = await r.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const out = new Uint8Array(chunks.reduce((a, b) => a + b.length, 0));
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Pure TypeScript .xlsx reader: extracts sheet1 rows (including sharedStrings + inlineStr + numeric values) to CSV.
 */
export async function extractCsvFromXlsxBytes(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder('utf-8');
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid .xlsx archive.');

  const cdSize = view.getUint32(eocd + 12, true);
  const cdOff = view.getUint32(eocd + 16, true);
  let pos = cdOff;
  const end = Math.min(bytes.length, cdOff + cdSize);

  let sheetXml = '';
  let sharedXml = '';

  while (pos + 46 <= end) {
    if (bytes[pos] !== 0x50 || bytes[pos + 1] !== 0x4b || bytes[pos + 2] !== 0x01 || bytes[pos + 3] !== 0x02) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const lhOff = view.getUint32(pos + 42, true);
    const name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));

    if (name === 'xl/worksheets/sheet1.xml' || name === 'xl/sharedStrings.xml') {
      const lhNameLen = view.getUint16(lhOff + 26, true);
      const lhExtraLen = view.getUint16(lhOff + 28, true);
      const dataStart = lhOff + 30 + lhNameLen + lhExtraLen;
      const slice = bytes.subarray(dataStart, dataStart + compSize);
      const raw = method === 0 ? slice : method === 8 ? await inflateRaw(slice) : new Uint8Array();
      const text = dec.decode(raw);
      if (name === 'xl/worksheets/sheet1.xml') sheetXml = text;
      else sharedXml = text;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }

  if (!sheetXml) throw new Error('Could not find xl/worksheets/sheet1.xml inside .xlsx.');

  const sharedStrings: string[] = [];
  if (sharedXml) {
    const sis = sharedXml.match(/<si\b[\s\S]*?<\/si>/g) ?? [];
    for (const si of sis) {
      const parts = Array.from(si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)).map((m) => m[1]);
      sharedStrings.push(parts.join(''));
    }
  }

  const rowBlocks = sheetXml.match(/<row\b[\s\S]*?<\/row>/g) ?? [];
  const csvLines: string[] = [];
  for (const rb of rowBlocks) {
    const cells = rb.match(/<c\b[\s\S]*?<\/c>/g) ?? [];
    const vals: string[] = [];
    for (const c of cells) {
      const isShared = /\bt="s"/.test(c);
      const inlineT = c.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
      const vMatch = c.match(/<v>([\s\S]*?)<\/v>/);
      if (inlineT) {
        vals.push(inlineT[1].replace(/,/g, ' ').trim());
      } else if (isShared && vMatch) {
        const idx = Number(vMatch[1]);
        vals.push((sharedStrings[idx] ?? '').replace(/,/g, ' ').trim());
      } else if (vMatch) {
        vals.push(vMatch[1].trim());
      }
    }
    if (vals.length > 0) csvLines.push(vals.join(','));
  }

  return csvLines.join('\n').trim();
}
