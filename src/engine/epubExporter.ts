import { stripLockMarkers } from './lockGuard';

function xmlEsc(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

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

function buildStoreZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const enc = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = enc.encode(file.content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); // store (required uncompressed for EPUB mimetype)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    localChunks.push(local, dataBytes);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralChunks.push(central);

    offset += local.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of localChunks) {
    out.set(c, pos);
    pos += c.length;
  }
  for (const c of centralChunks) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(eocd, pos);
  return out;
}

export interface EpubChapter {
  index: number;
  id: string;
  filename: string;
  title: string;
  body: string;
  words: number;
}

export function splitManuscriptIntoChapters(rawText: string, fallbackTitle = 'Chapter 1'): EpubChapter[] {
  const clean = stripLockMarkers(rawText).replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const sections = clean.split(/(?=^#{1,2}\s+.+$)/m).map((s) => s.trim()).filter(Boolean);
  const chapters: EpubChapter[] = [];

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const lines = sec.split('\n');
    let title = `${fallbackTitle} ${i + 1}`;
    let bodyLines = lines;
    if (/^#{1,2}\s+/.test(lines[0])) {
      title = lines[0].replace(/^#{1,2}\s+/, '').trim() || title;
      bodyLines = lines.slice(1);
    } else if (sections.length === 1) {
      title = fallbackTitle;
    }
    const body = bodyLines.join('\n').trim();
    const words = body.split(/\s+/).filter(Boolean).length;
    chapters.push({
      index: i + 1,
      id: `chap_${String(i + 1).padStart(3, '0')}`,
      filename: `chapter_${String(i + 1).padStart(3, '0')}.xhtml`,
      title,
      body: body || sec,
      words,
    });
  }
  return chapters;
}

function renderChapterXhtml(title: string, body: string): string {
  const paras = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (/^###\s+/.test(p)) {
        return `  <h2>${xmlEsc(p.replace(/^###\s+/, ''))}</h2>`;
      }
      return `  <p>${xmlEsc(p.replace(/\n/g, ' '))}</p>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">
<head>
  <title>${xmlEsc(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>${xmlEsc(title)}</h1>
${paras}
</body>
</html>`;
}

/**
 * Generates a valid EPUB 3.0 container (.epub ZIP) ready for Kindle/KDP, Apple Books, or Kobo.
 * 100% Zero-AI, zero external dependencies.
 */
export function buildEpubBytes(options: {
  title: string;
  author: string;
  manuscript: string;
  subtitle?: string;
  language?: string;
  isbn?: string;
  copyrightLine?: string;
}): { bytes: Uint8Array; chapters: EpubChapter[]; totalWords: number; estPrintPages: number } {
  const title = options.title.trim() || 'Untitled Book';
  const author = options.author.trim() || 'Author';
  const lang = (options.language || 'en').trim();
  const chapters = splitManuscriptIntoChapters(options.manuscript, title);
  const effectiveChapters: EpubChapter[] =
    chapters.length > 0
      ? chapters
      : [{ index: 1, id: 'chap_001', filename: 'chapter_001.xhtml', title, body: options.manuscript || 'Draft pending.', words: 0 }];

  const totalWords = effectiveChapters.reduce((sum, c) => sum + c.words, 0);
  const estPrintPages = Math.max(1, Math.ceil(totalWords / 275));
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const bookUuid = `urn:uuid:graphite-${Date.now().toString(16)}`;

  const css = `body { font-family: Georgia, "Times New Roman", serif; line-height: 1.6; margin: 5%; color: #111; }
h1 { font-size: 1.65em; margin: 1.4em 0 0.8em; page-break-before: always; }
h2 { font-size: 1.2em; margin: 1.2em 0 0.5em; }
p { text-indent: 1.25em; margin: 0 0 0.65em; }
p:first-of-type { text-indent: 0; }
.title-page { text-align: center; margin-top: 22%; }
.subtitle { font-style: italic; color: #444; margin-top: 0.5em; }
.author { margin-top: 2em; font-weight: bold; }
.copyright { margin-top: 3em; font-size: 0.85em; color: #555; }`;

  const titlePageXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${xmlEsc(lang)}">
<head><title>${xmlEsc(title)}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>
<body>
  <div class="title-page">
    <h1>${xmlEsc(title)}</h1>
    ${options.subtitle ? `<p class="subtitle">${xmlEsc(options.subtitle)}</p>` : ''}
    <p class="author">${xmlEsc(author)}</p>
    <p class="copyright">${xmlEsc(options.copyrightLine || `Copyright (c) ${new Date().getFullYear()} ${author}. Typeset in Graphite Studio.`)}</p>
  </div>
</body>
</html>`;

  const navItems = effectiveChapters
    .map((c) => `      <li><a href="${c.filename}">${xmlEsc(c.title)}</a></li>`)
    .join('\n');

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${xmlEsc(lang)}">
<head><title>Table of Contents</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
      <li><a href="title.xhtml">Title Page</a></li>
${navItems}
    </ol>
  </nav>
</body>
</html>`;

  const manifestItems = [
    `    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `    <item id="css" href="styles.css" media-type="text/css"/>`,
    `    <item id="titlepage" href="title.xhtml" media-type="application/xhtml+xml"/>`,
    ...effectiveChapters.map(
      (c) => `    <item id="${c.id}" href="${c.filename}" media-type="application/xhtml+xml"/>`
    ),
  ].join('\n');

  const spineItems = [
    `    <itemref idref="titlepage"/>`,
    ...effectiveChapters.map((c) => `    <itemref idref="${c.id}"/>`),
  ].join('\n');

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${xmlEsc(options.isbn?.trim() || bookUuid)}</dc:identifier>
    <dc:title>${xmlEsc(title)}</dc:title>
    <dc:creator>${xmlEsc(author)}</dc:creator>
    <dc:language>${xmlEsc(lang)}</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
${manifestItems}
  </manifest>
  <spine>
${spineItems}
  </spine>
</package>`;

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

  const files: Array<{ name: string; content: string }> = [
    { name: 'mimetype', content: 'application/epub+zip' },
    { name: 'META-INF/container.xml', content: containerXml },
    { name: 'OEBPS/content.opf', content: contentOpf },
    { name: 'OEBPS/nav.xhtml', content: navXhtml },
    { name: 'OEBPS/styles.css', content: css },
    { name: 'OEBPS/title.xhtml', content: titlePageXhtml },
    ...effectiveChapters.map((c) => ({
      name: `OEBPS/${c.filename}`,
      content: renderChapterXhtml(c.title, c.body),
    })),
  ];

  return {
    bytes: buildStoreZip(files),
    chapters: effectiveChapters,
    totalWords,
    estPrintPages,
  };
}
