// File conversion on the device: tables (CSV, TSV, JSON) and documents (TXT, Markdown, HTML, Word).
import { baseName } from './ui.js';
import { makePdf, jpegBytes } from './pdf.js';

const extOf = (name) => name.split('.').pop().toLowerCase();
const out = (file, text, ext, mime, info) => ({ blob: new Blob([text], { type: `${mime};charset=utf-8` }), name: `${baseName(file.name)}.${ext}`, info });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const page = (title, body) => `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>${esc(title)}</title>\n<style>body{font:16px/1.6 system-ui,sans-serif;max-width:48em;margin:2em auto;padding:0 1em}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;

/* ---------- tables ---------- */
function parseDelimited(text, sep) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

function jsonRows(data) {
  const list = Array.isArray(data) ? data : [data];
  if (list.every(Array.isArray)) return list.map((r) => r.map(plain));
  const keys = [...new Set(list.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : ['value'])))];
  return [keys, ...list.map((o) => keys.map((k) => plain(o && typeof o === 'object' ? o[k] : o)))];
}
const plain = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const writeDelimited = (rows, sep) => rows.map((r) => r.map((c) => (c.includes(sep) || /["\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(sep)).join('\r\n') + '\r\n';

export const tableTool = {
  title: 'Table converter',
  accept: '.csv,.tsv,.json',
  filter: (f) => /\.(csv|tsv|json)$/i.test(f.name),
  dropHint: 'CSV · TSV · JSON',
  options: [{ id: 'format', label: 'Convert to', type: 'select', value: 'csv', choices: [['csv', 'CSV'], ['json', 'JSON'], ['tsv', 'TSV'], ['md', 'Markdown'], ['html', 'HTML']] }],
  async process(file, o, progress) {
    const text = (await file.text()).replace(/^﻿/, '');
    progress(0.4, 'reading…');
    const from = extOf(file.name);
    const rows = from === 'json' ? jsonRows(JSON.parse(text)) : parseDelimited(text, from === 'tsv' ? '\t' : ',');
    if (!rows.length) throw new Error('This file has no rows in it.');
    const info = `${rows.length - 1} rows`;
    const [head, ...body] = rows;
    progress(0.7, 'writing…');
    if (o.format === 'json') return out(file, JSON.stringify(body.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']))), null, 2) + '\n', 'json', 'application/json', info);
    if (o.format === 'csv') return out(file, '﻿' + writeDelimited(rows, ','), 'csv', 'text/csv', info);
    if (o.format === 'tsv') return out(file, writeDelimited(rows, '\t'), 'tsv', 'text/tab-separated-values', info);
    if (o.format === 'md') {
      const line = (r) => `| ${head.map((_, i) => (r[i] ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')).join(' | ')} |`;
      return out(file, [line(head), `|${head.map(() => ' --- ').join('|')}|`, ...body.map(line)].join('\n') + '\n', 'md', 'text/markdown', info);
    }
    const tr = (r, tag) => `<tr>${head.map((_, i) => `<${tag}>${esc(r[i] ?? '')}</${tag}>`).join('')}</tr>`;
    return out(file, page(baseName(file.name), `<table>\n${tr(head, 'th')}\n${body.map((r) => tr(r, 'td')).join('\n')}\n</table>`), 'html', 'text/html', info);
  },
};

/* ---------- documents ---------- */
/** Reads one entry of a zip file (a .docx is a zip). */
async function unzip(file, wanted) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const v = new DataView(buf.buffer);
  let end = buf.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This does not look like a Word file.');
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const method = v.getUint16(at + 10, true), packed = v.getUint32(at + 20, true), len = v.getUint16(at + 28, true);
    const name = new TextDecoder().decode(buf.subarray(at + 46, at + 46 + len));
    if (name === wanted) {
      const local = v.getUint32(at + 42, true);
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = buf.subarray(start, start + packed);
      if (!method) return new TextDecoder().decode(data);
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  throw new Error('No text found in this Word file.');
}

async function docxText(file) {
  const xml = new DOMParser().parseFromString(await unzip(file, 'word/document.xml'), 'application/xml');
  return [...xml.getElementsByTagName('w:p')]
    .map((p) => [...p.getElementsByTagName('*')].map((n) => (n.tagName === 'w:t' ? n.textContent : n.tagName === 'w:tab' ? '\t' : n.tagName === 'w:br' ? '\n' : '')).join(''))
    .join('\n');
}

/** Just enough Markdown: headings, lists, code, bold, italic, links, paragraphs. Everything is escaped first. */
function markdown(src) {
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:|mailto:)[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const html = [];
  let list = '', code = null, para = [];
  const flush = () => { if (para.length) html.push(`<p>${inline(para.join(' '))}</p>`); para = []; if (list) html.push(`</${list}>`); list = ''; };
  for (const line of src.split(/\r?\n/)) {
    if (code) { if (/^```/.test(line)) { html.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); code = null; } else code.push(line); continue; }
    let m;
    if (/^```/.test(line)) { flush(); code = []; }
    else if ((m = line.match(/^(#{1,6})\s+(.*)/))) { flush(); html.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); }
    else if ((m = line.match(/^\s*([-*+]|\d+\.)\s+(.*)/))) {
      const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (list !== tag) { flush(); list = tag; html.push(`<${tag}>`); }
      html.push(`<li>${inline(m[2])}</li>`);
    } else if (!line.trim()) flush();
    else para.push(line.trim());
  }
  if (code) html.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
  flush();
  return html.join('\n');
}

/** Plain text of an HTML page, one line per block. The page is only parsed, never run. */
function htmlText(src) {
  const doc = new DOMParser().parseFromString(src, 'text/html');
  doc.querySelectorAll('script,style,noscript,template').forEach((n) => n.remove());
  doc.querySelectorAll('p,div,li,tr,br,h1,h2,h3,h4,h5,h6,pre,blockquote,section,article').forEach((n) => n.append('\n'));
  return doc.body.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Lays text out on A4 pages drawn as pictures, so any language prints correctly. */
async function textPdf(text) {
  const W = 1240, H = 1754, M = 110, LH = 36;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const font = '24px "Noto Sans JP", system-ui, sans-serif';
  g.font = font;
  const lines = [];
  for (const para of text.replace(/\t/g, '    ').split(/\r?\n/)) {
    let line = '';
    for (const word of para.match(/[\x21-\x7e]+\s*|[\s\S]/g) || []) {
      if (line && g.measureText(line + word).width > W - M * 2) { lines.push(line); line = ''; }
      line += word;
      while (g.measureText(line).width > W - M * 2) {
        let cut = line.length - 1;
        while (cut > 1 && g.measureText(line.slice(0, cut)).width > W - M * 2) cut--;
        lines.push(line.slice(0, cut)); line = line.slice(cut);
      }
    }
    lines.push(line);
  }
  const per = Math.floor((H - M * 2) / LH), pages = [];
  if (lines.length > per * 200) throw new Error('This document is too long to turn into a PDF here.');
  for (let at = 0; at < lines.length; at += per) {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#111'; g.font = font; g.textBaseline = 'top';
    lines.slice(at, at + per).forEach((l, i) => g.fillText(l, M, M + i * LH));
    pages.push({ jpeg: await jpegBytes(canvas, 0.9), w: W, h: H, pw: 595, ph: 842 });
  }
  return { blob: makePdf(pages), count: pages.length };
}

export const docTool = {
  title: 'Document converter',
  accept: '.txt,.md,.markdown,.html,.htm,.docx',
  filter: (f) => /\.(txt|md|markdown|html?|docx)$/i.test(f.name),
  dropHint: 'TXT · MD · HTML · DOCX',
  options: [{ id: 'format', label: 'Convert to', type: 'select', value: 'pdf', choices: [['pdf', 'PDF'], ['txt', 'TXT'], ['html', 'HTML'], ['md', 'Markdown']] }],
  async process(file, o, progress) {
    const from = extOf(file.name);
    const raw = from === 'docx' ? await docxText(file) : (await file.text()).replace(/^﻿/, '');
    progress(0.4, 'reading…');
    const isHtml = from === 'html' || from === 'htm';
    const text = isHtml ? htmlText(raw) : raw;
    if (!text.trim()) throw new Error('This document has no text in it.');
    progress(0.7, 'writing…');
    const name = baseName(file.name);
    if (o.format === 'pdf') {
      const { blob, count } = await textPdf(text);
      return { blob, name: `${name}.pdf`, info: `${count} page${count > 1 ? 's' : ''}` };
    }
    if (o.format === 'txt') return out(file, text, 'txt', 'text/plain');
    if (o.format === 'md') return out(file, text, 'md', 'text/markdown');
    const body = from === 'md' || from === 'markdown' ? markdown(raw)
      : text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
    return out(file, isHtml ? raw : page(name, body), 'html', 'text/html');
  },
};
