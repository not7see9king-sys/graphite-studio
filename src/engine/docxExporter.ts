import { stripLockMarkers } from './lockGuard';

function xmlEscape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Standard IEEE 802.3 CRC32 table for valid uncompressed (store) ZIP containers
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(files: Array<{ name: string; content: string }>): Uint8Array {
  const enc = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = enc.encode(file.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // method: store (0)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localChunks.push(local, dataBytes);

    // Central directory header (46 bytes + name)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralChunks.push(central);
    offset += local.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of [...localChunks, ...centralChunks, eocd]) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

/**
 * Generates a valid, standards-compliant OpenXML (.docx) binary opened natively
 * by LibreOffice Writer, Microsoft Word, and Google Docs. Zero external dependencies.
 */
export function buildDocxBytes(title: string, author: string, body: string): Uint8Array {
  const clean = stripLockMarkers(body).trim();
  const paragraphs = clean ? clean.split(/\n{2,}/) : [''];

  const bodyXmlParts: string[] = [];
  bodyXmlParts.push(
    `<w:p><w:pPr><w:spacing w:after="240"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t xml:space="preserve">${xmlEscape(
      title || 'Untitled Manuscript'
    )}</w:t></w:r></w:p>`
  );

  if (author.trim()) {
    bodyXmlParts.push(
      `<w:p><w:pPr><w:spacing w:after="360"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="555555"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">By ${xmlEscape(
        author.trim()
      )}</w:t></w:r></w:p>`
    );
  }

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const isHeading = /^#{1,3}\s+/.test(trimmed);
    const text = trimmed.replace(/^#{1,6}\s+/, '');
    const runs = text
      .split('\n')
      .map((line, idx) =>
        idx === 0
          ? `<w:r>${isHeading ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : '<w:rPr><w:sz w:val="24"/></w:rPr>'}<w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r>`
          : `<w:r><w:br/><w:rPr><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r>`
      )
      .join('');
    bodyXmlParts.push(
      `<w:p><w:pPr><w:spacing w:after="180" w:line="312" w:lineRule="auto"/></w:pPr>${runs}</w:p>`
    );
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXmlParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return buildZipStore([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'word/_rels/document.xml.rels', content: docRelsXml },
    { name: 'word/document.xml', content: documentXml },
  ]);
}

export function buildPrintableHtml(title: string, author: string, body: string): string {
  const clean = stripLockMarkers(body).trim();
  const htmlParas = clean
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (/^#{1,3}\s+/.test(p)) {
        return `<h2>${xmlEscape(p.replace(/^#{1,6}\s+/, ''))}</h2>`;
      }
      return `<p>${xmlEscape(p).replace(/\n/g, '<br/>')}</p>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${xmlEscape(title || 'Untitled')}</title>
  <style>
    @page { margin: 1in; }
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: #111827;
      line-height: 1.7;
      font-size: 12pt;
      max-width: 6.5in;
      margin: 0 auto;
    }
    h1 { font-size: 20pt; margin-bottom: 0.25em; }
    .author { font-style: italic; color: #4b5563; margin-bottom: 2em; }
    h2 { font-size: 14pt; margin-top: 1.5em; margin-bottom: 0.5em; }
    p { margin: 0 0 1em 0; text-align: left; }
  </style>
</head>
<body>
  <h1>${xmlEscape(title || 'Untitled Manuscript')}</h1>
  ${author.trim() ? `<div class="author">By ${xmlEscape(author.trim())}</div>` : ''}
  ${htmlParas}
</body>
</html>`;
}
