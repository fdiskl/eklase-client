// Tiny generators for downloadable files, no dependencies: a PDF, a PNG, a DOCX (stored zip) and plain text.
import type { FileKind } from "./text";

const enc = new TextEncoder();
const ascii = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "?");

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes: Uint8Array, start = 0) {
  let c = start ^ 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u32be = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

// ---- PDF ----
export function makePdf(title: string, pages = 2): Uint8Array {
  const esc = (s: string) => ascii(s).replace(/([\\()])/g, "\\$1");
  const objs: string[] = [];
  const kids: number[] = [];
  const first = 4; // 1 catalog, 2 pages, 3 font
  for (let p = 0; p < pages; p++) {
    const lines = [`BT /F1 20 Tf 56 780 Td (${esc(title)}) Tj ET`, `BT /F1 10 Tf 56 760 Td (Demo dokuments, lapa ${p + 1} no ${pages}) Tj ET`];
    for (let i = 0; i < 34; i++) lines.push(`BT /F1 11 Tf 56 ${730 - i * 20} Td (${esc(`Rinda ${i + 1}: Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor.`)}) Tj ET`);
    lines.push("0.2 0.35 0.8 rg 56 40 480 6 re f");
    const stream = lines.join("\n");
    const pageNo = first + p * 2;
    kids.push(pageNo);
    objs[pageNo] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageNo + 1} 0 R >>`;
    objs[pageNo + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  }
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${pages} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return enc.encode(out);
}

// ---- PNG (uncompressed deflate blocks) ----
export function makePng(w = 360, h = 220): Uint8Array {
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    for (let x = 0; x < w; x++) {
      const i = row + 1 + x * 3;
      const dx = x - w / 2, dy = y - h / 2;
      const ring = Math.abs(Math.hypot(dx, dy) - 70) < 6;
      const grid = x % 40 === 0 || y % 40 === 0;
      raw[i] = ring ? 250 : grid ? 200 : 40 + (x * 150) / w;
      raw[i + 1] = ring ? 200 : grid ? 210 : 90 + (y * 120) / h;
      raw[i + 2] = ring ? 40 : grid ? 230 : 200;
    }
  }
  const blocks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  for (let at = 0; at < raw.length; at += 65535) {
    const chunk = raw.subarray(at, at + 65535);
    const last = at + 65535 >= raw.length ? 1 : 0;
    blocks.push(new Uint8Array([last, chunk.length & 255, chunk.length >> 8, ~chunk.length & 255, (~chunk.length >> 8) & 255]), chunk);
  }
  let a = 1, b = 0;
  for (const v of raw) {
    a = (a + v) % 65521;
    b = (b + a) % 65521;
  }
  blocks.push(u32be(((b << 16) | a) >>> 0));
  const chunk = (type: string, data: Uint8Array) => {
    const t = enc.encode(type);
    return concat([u32be(data.length), t, data, u32be(crc32(concat([t, data])))]);
  };
  const ihdr = concat([u32be(w), u32be(h), new Uint8Array([8, 2, 0, 0, 0])]);
  return concat([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", concat(blocks)), chunk("IEND", new Uint8Array())]);
}

// ---- ZIP (stored) and DOCX ----
export function makeZip(files: Record<string, string | Uint8Array>): Uint8Array {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const le = (n: number, bytes: number) => Uint8Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 255);
  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === "string" ? enc.encode(content) : content;
    const nm = enc.encode(name);
    const crc = crc32(data);
    const head = concat([le(0x04034b50, 4), le(20, 2), le(0, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(nm.length, 2), le(0, 2), nm]);
    local.push(head, data);
    central.push(concat([le(0x02014b50, 4), le(20, 2), le(20, 2), le(0, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(nm.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(offset, 4), nm]));
    offset += head.length + data.length;
  }
  const cd = concat(central);
  const end = concat([le(0x06054b50, 4), le(0, 2), le(0, 2), le(central.length, 2), le(central.length, 2), le(cd.length, 4), le(offset, 4), le(0, 2)]);
  return concat([...local, cd, end]);
}

export function makeDocx(title: string): Uint8Array {
  const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const p = (t: string, bold = false) => `<w:p><w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`;
  const body = [p(title, true), ...Array.from({ length: 12 }, (_, i) => p(`${i + 1}. Šis ir demonstrācijas dokuments ar latviešu rakstzīmēm: āčēģīķļņšūž. Lorem ipsum dolor sit amet, consectetur adipiscing elit.`))].join("");
  return makeZip({
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`,
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`,
  });
}

export interface Generated {
  bytes: Uint8Array;
  type: string;
}

export function generate(kind: FileKind, title: string): Generated {
  switch (kind) {
    case "pdf": return { bytes: makePdf(title), type: "application/pdf" };
    case "png": return { bytes: makePng(), type: "image/png" };
    case "docx": return { bytes: makeDocx(title), type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    case "txt": return { bytes: enc.encode(`${title}\n\nDemonstrācijas teksta fails.\nĀčēģīķļņšūž — latviešu rakstzīmes.\n${"Garā rinda bez atstarpēm: " + "abcdefghij".repeat(30)}\n`), type: "text/plain;charset=utf-8" };
    // No renderer for these: the viewer offers a download instead.
    case "xlsx": return { bytes: makeZip({ "readme.txt": "demo" }), type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
    case "pptx": return { bytes: makeZip({ "readme.txt": "demo" }), type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
    case "zip": return { bytes: makeZip({ "demo.txt": "demo" }), type: "application/zip" };
  }
}
