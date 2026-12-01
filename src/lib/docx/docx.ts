// Leer y crear documentos Word (.docx) sencillos. Solo servidor (usa node:zlib a través de ./zip).
// - docxToText: texto plano de un .docx (párrafos y tablas, una fila de tabla por línea con « | »).
// - buildDocx: documento con título, encabezados, párrafos y listas; se abre en Word, Google Docs y LibreOffice.
import { readZipEntry, writeZip } from "./zip";

export const MAX_DOCX_BYTES = 3_000_000;

const decodeXml = (s: string): string =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** ¿Empieza como un ZIP (PK\x03\x04)? Un .docx siempre lo es. */
export const looksLikeZip = (b: Uint8Array): boolean => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

export function docxToText(bytes: Uint8Array): string | null {
  if (!looksLikeZip(bytes) || bytes.length > MAX_DOCX_BYTES) return null;
  const xmlBytes = readZipEntry(bytes, "word/document.xml");
  if (!xmlBytes) return null;
  const xml = new TextDecoder("utf-8").decode(xmlBytes);
  const body = (/<w:body[^>]*>([\s\S]*)<\/w:body>/.exec(xml) ?? [])[1] ?? xml;

  const lines: string[] = [];
  let para = "";
  let cell = "";
  let row: string[] = [];
  let tableDepth = 0;
  let inCell = false;
  const tokens = body.matchAll(/<w:tbl[ >]|<\/w:tbl>|<w:tr[ >]|<\/w:tr>|<w:tc[ >]|<\/w:tc>|<\/w:p>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>/g);
  for (const m of tokens) {
    const t = m[0];
    if (t.startsWith("<w:tbl")) tableDepth++;
    else if (t === "</w:tbl>") tableDepth = Math.max(0, tableDepth - 1);
    else if (t.startsWith("<w:tr")) row = [];
    else if (t === "</w:tr>") {
      const line = row.map((c) => c.trim()).filter(Boolean).join(" | ");
      if (line) lines.push(line);
      row = [];
    } else if (t.startsWith("<w:tc")) {
      inCell = true;
      cell = "";
    } else if (t === "</w:tc>") {
      row.push(cell.replace(/\s+/g, " "));
      inCell = false;
    } else if (t === "</w:p>") {
      if (inCell && tableDepth > 0) cell += (cell ? " " : "") + para;
      else lines.push(para);
      para = "";
    } else if (t === "<w:tab/>") para += "\t";
    else if (t === "<w:br/>" || t === "<w:cr/>") para += "\n";
    else para += decodeXml(m[1] ?? "");
  }
  if (para) lines.push(para);
  return lines
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── Creación ──────────────────────────────────────────────────────
export type DocBlock =
  | { kind: "title"; text: string }
  | { kind: "subtitle"; text: string }
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "p"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "note"; text: string };

const esc = (s: string): string =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

function run(text: string, props = ""): string {
  // Respeta saltos de línea dentro de un párrafo.
  return text
    .split("\n")
    .map((part, i) => `${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${esc(part)}</w:t>`)
    .map((t) => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}${t}</w:r>`)
    .join("");
}

function block(b: DocBlock): string {
  switch (b.kind) {
    case "title":
      return `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${run(b.text)}</w:p>`;
    case "subtitle":
      return `<w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr>${run(b.text)}</w:p>`;
    case "h1":
      return `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run(b.text)}</w:p>`;
    case "h2":
      return `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>${run(b.text)}</w:p>`;
    case "bullet":
      return `<w:p><w:pPr><w:pStyle w:val="ListBullet"/></w:pPr>${run(`• ${b.text}`)}</w:p>`;
    case "note":
      return `<w:p>${run(b.text, '<w:i/><w:color w:val="6B7280"/><w:sz w:val="18"/>')}</w:p>`;
    default:
      return `<w:p>${run(b.text)}</w:p>`;
  }
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:color w:val="0E7490"/><w:sz w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:color w:val="6B7280"/><w:sz w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="111827"/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="0E7490"/><w:sz w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/><w:ind w:left="360"/></w:pPr></w:style>
</w:styles>`;

export function buildDocx(blocks: DocBlock[], meta: { title: string; author?: string } = { title: "Documento" }): Uint8Array {
  const enc = new TextEncoder();
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${blocks.map(block).join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(meta.title)}</dc:title><dc:creator>${esc(meta.author ?? "LOCALIS AI")}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`;
  return writeZip([
    { name: "[Content_Types].xml", data: enc.encode(CONTENT_TYPES) },
    { name: "_rels/.rels", data: enc.encode(ROOT_RELS) },
    { name: "word/_rels/document.xml.rels", data: enc.encode(DOC_RELS) },
    { name: "word/document.xml", data: enc.encode(document) },
    { name: "word/styles.xml", data: enc.encode(STYLES) },
    { name: "docProps/core.xml", data: enc.encode(core) },
  ]);
}

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Nombre de archivo seguro para la descarga. */
export const docxFileName = (base: string): string =>
  `${
    base
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "documento"
  }.docx`;
