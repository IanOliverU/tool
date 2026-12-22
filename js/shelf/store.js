// The pick-up shelf: every converted file is kept here for a day, to be previewed and downloaded later.
// IndexedDB when it works, memory when it does not (private mode, full disk, a file over the cap).
// The file just made is never the one that gets dropped to make room.

/** How long a file stays on the shelf, counted from its `at`. */
export const KEEP_MS = 24 * 60 * 60 * 1000;

const GB = 1024 ** 3;
const MAX_ITEMS = 200;
const THUMB = 320;

/* ---------- what kind of file is it ---------- */
const EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', html: 'text/html', htm: 'text/html', srt: 'text/plain', vtt: 'text/vtt',
  csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json',
};
const extOf = (name) => (/\.([^.\\/]+)$/.exec(name)?.[1] || '').toLowerCase();

function kindOf(type, ext) {
  if (/^(csv|tsv|json|xls|xlsx|ods)$/.test(ext)) return 'table';
  const t = type && type !== 'application/octet-stream' ? type : EXT[ext] || '';
  const media = /^(image|video|audio)\//.exec(t);
  if (media) return media[1];
  if (t.startsWith('application/pdf')) return 'pdf';
  if (/^(text\/(csv|tab-separated-values)|application\/json)/.test(t)) return 'table';
  return t.startsWith('text/') ? 'text' : 'other';
}

/* ---------- thumbnails (only when the caller has none) ---------- */
/** Resolves once the event fires; rejects on 'error' or after a while, so a bad file never stalls the shelf. */
const once = (target, event, ms = 6000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('timeout')), ms);
  target.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
  target.addEventListener('error', () => { clearTimeout(timer); reject(new Error('unreadable')); }, { once: true });
});

function shrink(source, w, h) {
  if (!w || !h) return null;
  const k = Math.min(1, THUMB / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
}

async function makeThumb(blob, kind) {
  if (typeof document === 'undefined' || (kind !== 'image' && kind !== 'video')) return null;
  if (kind === 'image' && blob.size > 80 * 1024 ** 2) return null; // decoding it could run the tab out of memory
  const url = URL.createObjectURL(blob);
  const node = kind === 'image' ? new Image() : document.createElement('video');
  try {
    if (kind === 'image') {
      const ready = once(node, 'load');
      node.src = url;
      await ready;
      return await shrink(node, node.naturalWidth, node.naturalHeight);
    }
    node.muted = true; node.playsInline = true; node.preload = 'auto';
    const ready = once(node, 'loadeddata');
    node.src = url;
    await ready;
    if (node.duration > 0.2) { // the very first frame is often black
      const sought = once(node, 'seeked', 3000);
      node.currentTime = Math.min(1, node.duration / 10);
      await sought.catch(() => {});
    }
    return await shrink(node, node.videoWidth, node.videoHeight);
  } catch {
    return null;
  } finally {
    if (kind === 'video') { node.removeAttribute('src'); node.load(); }
    URL.revokeObjectURL(url);
  }
}

/* ---------- IndexedDB ---------- */
// Details and contents live in separate stores, so renaming never rewrites a large file.
function openDb(name) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (db) => { if (done) db?.close(); else { done = true; resolve(db); } };
    try {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('meta', { keyPath: 'id' }); req.result.createObjectStore('blobs'); };
      req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); finish(req.result); };
      req.onerror = (e) => { e.preventDefault(); finish(null); };
      setTimeout(() => finish(null), 5000);
    } catch { finish(null); }
  });
}

/** One transaction. `work` queues requests and returns a getter for the result, read after commit. */
function tx(db, mode, work) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(['meta', 'blobs'], mode);
    let result;
    t.oncomplete = () => resolve(result?.());
    t.onabort = () => reject(t.error || new Error('aborted'));
    result = work(t.objectStore('meta'), t.objectStore('blobs'));
  });
}
const allMeta = (db) => tx(db, 'readonly', (meta) => { const r = meta.getAll(); return () => r.result; });
const erase = (db, ids) => tx(db, 'readwrite', (meta, blobs) => { for (const id of ids) { meta.delete(id); blobs.delete(id); } });
const newestFirst = (a, b) => b.at - a.at;

/* ---------- the shelf ---------- */
/** `cap` limits what is kept on disk, `memoryCap` what is kept only in memory. Options are mainly for tests. */
export function createShelf({ dbName = 'kitbag-shelf', cap, memoryCap = 1.5 * GB, maxItems = MAX_ITEMS, keepMs = KEEP_MS, sweepMs = 60000 } = {}) {
  const memory = new Map(); // id -> record that is not (or not yet) on disk
  const listeners = new Set();
  let db = null, last = 0, queue = Promise.resolve();
  let broken = typeof indexedDB === 'undefined';

  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(dbName);
  if (channel) channel.onmessage = emit; // another tab changed the shelf
  const changed = () => { emit(); channel?.postMessage(1); };

  const expired = (r) => Date.now() - r.at >= keepMs;
  /** Removes everything older than a day, on disk and in memory. */
  async function purge() {
    let gone = 0;
    for (const r of memory.values()) if (expired(r)) { memory.delete(r.id); gone++; }
    if (db) {
      try {
        const ids = (await allMeta(db)).filter(expired).map((r) => r.id);
        if (ids.length) { await erase(db, ids); gone += ids.length; }
      } catch (e) { console.warn('shelf: could not tidy', e); }
    }
    if (gone) changed();
  }

  const ready = (broken ? Promise.resolve() : openDb(dbName).then((d) => { db = d; broken = !d; })).then(purge);
  setInterval(() => ready.then(purge), sweepMs);
  /** Changes run one at a time, in the order asked for. */
  const change = (job) => { const p = queue.then(() => ready).then(job); queue = p.catch(() => {}); return p; };

  /** Writes the record to disk, making room oldest-first. False means it has to stay in memory. */
  async function store(record) {
    if (!db) return false;
    try {
      const estimate = await navigator.storage?.estimate?.().catch(() => null);
      const limit = cap ?? Math.min(2 * GB, estimate?.quota ? estimate.quota / 2 : 2 * GB);
      if (record.size > limit) return false; // too big to keep: leave the older files alone
      const old = (await allMeta(db)).sort(newestFirst);
      let total = old.reduce((n, r) => n + r.size, 0);
      // no amount of eviction would make it fit on this disk
      if (estimate?.quota && record.size > estimate.quota - estimate.usage + total) return false;
      const drop = [];
      while (old.length && (total + record.size > limit || old.length >= maxItems)) {
        const r = old.pop();
        total -= r.size; drop.push(r.id);
      }
      const { blob, stored, ...details } = record;
      for (;;) {
        try {
          // eviction and write share a transaction: if the write fails, nothing is deleted
          await tx(db, 'readwrite', (meta, blobs) => {
            for (const id of drop) { meta.delete(id); blobs.delete(id); }
            meta.put(details);
            blobs.put(blob, record.id);
          });
          return true;
        } catch (e) {
          if (e?.name !== 'QuotaExceededError' || !old.length) return false;
          drop.push(old.pop().id); // the browser allows less than it said: free one more and retry
        }
      }
    } catch (e) {
      console.warn('shelf: could not store', e);
      return false;
    }
  }

  function trimMemory(keep) {
    const items = [...memory.values()].sort(newestFirst);
    let total = keep.size, count = 1;
    for (const r of items) {
      if (r === keep) continue;
      if (total + r.size > memoryCap || count >= maxItems) memory.delete(r.id);
      else { total += r.size; count++; }
    }
  }

  async function list() {
    await ready;
    await purge();
    let disk = [];
    if (db) {
      try {
        disk = await tx(db, 'readonly', (meta, blobs) => {
          const m = meta.getAll(), k = blobs.getAllKeys(), b = blobs.getAll(); // blobs are handles, not copies
          return () => {
            const byId = new Map(k.result.map((id, i) => [id, b.result[i]]));
            return m.result.filter((r) => byId.has(r.id)).map((r) => ({ ...r, blob: byId.get(r.id), stored: true }));
          };
        });
      } catch (e) { console.warn('shelf: could not read', e); }
    }
    return [...disk.filter((r) => !memory.has(r.id)), ...[...memory.values()].map((r) => ({ ...r }))].sort(newestFirst);
  }

  async function get(id) {
    await ready;
    const held = memory.get(id);
    if (held) return expired(held) ? null : { ...held };
    if (!db) return null;
    try {
      return await tx(db, 'readonly', (meta, blobs) => {
        const m = meta.get(id), b = blobs.get(id);
        return () => (m.result && b.result && !expired(m.result) ? { ...m.result, blob: b.result, stored: true } : null);
      });
    } catch { return null; }
  }

  return {
    add({ blob, name, tool = '', thumb = null }) {
      if (!(blob instanceof Blob)) return Promise.reject(new TypeError('shelf.add needs a blob'));
      const at = (last = Math.max(Date.now(), last + 1));
      return change(async () => {
        const label = String(name || 'file');
        const ext = extOf(label);
        const type = blob.type || EXT[ext] || 'application/octet-stream';
        const kind = kindOf(blob.type, ext);
        const record = {
          id: crypto.randomUUID?.() ?? `${at.toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
          name: label, tool, kind, type, size: blob.size, at,
          blob: blob.type ? blob : blob.slice(0, blob.size, type), // a slice is a view, not a copy
          thumb: null, stored: false,
        };
        memory.set(record.id, record); // safe from here on, whatever happens next
        record.thumb = thumb || (await makeThumb(record.blob, kind));
        if (await store(record)) { record.stored = true; memory.delete(record.id); }
        else trimMemory(record);
        changed();
        return { ...record };
      });
    },

    list,
    get,

    remove(id) {
      return change(async () => {
        memory.delete(id);
        if (db) await erase(db, [id]);
        changed();
      });
    },

    rename(id, name) {
      return change(async () => {
        const next = String(name ?? '').trim();
        const held = memory.get(id);
        if (held) {
          if (next) held.name = next;
        } else if (db && next) {
          await tx(db, 'readwrite', (meta) => {
            const r = meta.get(id);
            r.onsuccess = () => { if (r.result) meta.put({ ...r.result, name: next }); };
          });
        }
        changed();
        return get(id);
      });
    },

    clear() {
      return change(async () => {
        memory.clear();
        if (db) await tx(db, 'readwrite', (meta, blobs) => { meta.clear(); blobs.clear(); });
        changed();
      });
    },

    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    /** False when files would not survive a reload. */
    get persisted() { return !broken && memory.size === 0; },
  };
}

export const shelf = createShelf();

/* ---------- ZIP (store only) ---------- */
// The archive is a Blob made of headers and the original blobs, so file contents are never copied;
// each one is only streamed through once for its checksum. ZIP64 is used past 4 GB or 65,535 files.
const CRC = Array.from({ length: 8 }, () => new Uint32Array(256));
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[0][n] = c >>> 0;
}
for (let n = 0; n < 256; n++) for (let t = 1; t < 8; t++) CRC[t][n] = (CRC[0][CRC[t - 1][n] & 255] ^ (CRC[t - 1][n] >>> 8)) >>> 0;

async function crc32(blob, step) {
  const [a, b, c, d, e, f, g, h] = CRC;
  const reader = blob.stream().getReader();
  let x = -1;
  for (;;) {
    const { done, value: p } = await reader.read();
    if (done) return (x ^ -1) >>> 0;
    let i = 0;
    for (const end = p.length - 7; i < end; i += 8) {
      x ^= p[i] | (p[i + 1] << 8) | (p[i + 2] << 16) | (p[i + 3] << 24);
      x = h[x & 255] ^ g[(x >>> 8) & 255] ^ f[(x >>> 16) & 255] ^ e[x >>> 24] ^ d[p[i + 4]] ^ c[p[i + 5]] ^ b[p[i + 6]] ^ a[p[i + 7]];
    }
    for (; i < p.length; i++) x = a[(x ^ p[i]) & 255] ^ (x >>> 8);
    step(p.length);
  }
}

/** Little-endian fields: [bytes, value] pairs. */
function fields(...list) {
  const out = new Uint8Array(list.reduce((n, [size]) => n + size, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [size, value] of list) {
    if (size === 2) view.setUint16(at, value, true);
    else if (size === 4) view.setUint32(at, value, true);
    else view.setBigUint64(at, BigInt(value), true);
    at += size;
  }
  return out;
}

function uniqueName(name, used) {
  const clean = String(name || '').replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').replace(/^\.+$/, '') || 'file';
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean, ext = dot > 0 ? clean.slice(dot) : '';
  let next = clean;
  for (let n = 2; used.has(next.toLowerCase()); n++) next = `${stem} (${n})${ext}`;
  used.add(next.toLowerCase());
  return next;
}

/** `onProgress` (optional) gets 0..1 while checksums are read. */
export async function zipAll(records, onProgress) {
  const MAX = 0xffffffff;
  const items = records.filter((r) => r?.blob);
  const all = items.reduce((n, r) => n + r.blob.size, 0) || 1;
  const used = new Set(), parts = [], central = [];
  let offset = 0, read = 0;
  for (const item of items) {
    const name = new TextEncoder().encode(uniqueName(item.name, used));
    const size = item.blob.size, big = size >= MAX, far = offset >= MAX;
    const crc = await crc32(item.blob, (n) => { read += n; onProgress?.(Math.min(1, read / all)); });
    const d = new Date(item.at || Date.now());
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const common = (extra) => [[2, big || far ? 45 : 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc],
      [4, big ? MAX : size], [4, big ? MAX : size], [2, name.length], [2, extra]];

    const localExtra = big ? fields([2, 1], [2, 16], [8, size], [8, size]) : new Uint8Array(0);
    const local = fields([4, 0x04034b50], ...common(localExtra.length));
    parts.push(local, name, localExtra, item.blob);

    const wide = [...(big ? [[8, size], [8, size]] : []), ...(far ? [[8, offset]] : [])];
    const extra = wide.length ? fields([2, 1], [2, wide.length * 8], ...wide) : new Uint8Array(0);
    central.push(fields([4, 0x02014b50], [2, 45], ...common(extra.length), [2, 0], [2, 0], [2, 0], [4, 0], [4, far ? MAX : offset]), name, extra);
    offset += local.length + name.length + localExtra.length + size;
  }
  const count = items.length;
  const length = central.reduce((n, p) => n + p.length, 0);
  const end = [];
  if (count >= 0xffff || offset >= MAX || length >= MAX) {
    end.push(fields([4, 0x06064b50], [8, 44], [2, 45], [2, 45], [4, 0], [4, 0], [8, count], [8, count], [8, length], [8, offset]));
    end.push(fields([4, 0x07064b50], [4, 0], [8, offset + length], [4, 1]));
  }
  end.push(fields([4, 0x06054b50], [2, 0], [2, 0], [2, Math.min(count, 0xffff)], [2, Math.min(count, 0xffff)], [4, Math.min(length, MAX)], [4, Math.min(offset, MAX)], [2, 0]));
  onProgress?.(1);
  return new Blob([...parts, ...central, ...end], { type: 'application/zip' });
}
