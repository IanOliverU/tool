// Lazy-loaded ffmpeg.wasm (single-threaded core, no special server headers required).
import { FFmpeg } from '../vendor/ffmpeg/index.js';
import { toBlobURL } from '../vendor/util/index.js';

const CORE = window.KITBAG_FFMPEG_CORE || 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

let ff = null;
let loading = null;
let onProgress = null;
let tail = [];
let chain = Promise.resolve(); // ffmpeg runs one job at a time

async function get(status) {
  if (ff) return ff;
  loading ??= (async () => {
    const f = new FFmpeg();
    f.on('progress', ({ progress }) => onProgress?.(progress));
    f.on('log', ({ message }) => { tail.push(message); if (tail.length > 12) tail.shift(); });
    status?.('downloading converter engine (~30 MB, cached afterwards)…');
    await f.load({
      coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, 'application/wasm'),
    });
    ff = f;
    return f;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

/**
 * Runs ffmpeg on `file`. `args` go between -i and the output name.
 * Returns the output as a Blob.
 */
export function convert(file, outExt, args, mime, progress) {
  const job = chain.then(async () => {
    const f = await get((m) => progress(0.02, m));
    const id = Math.random().toString(36).slice(2, 8);
    const inExt = (file.name.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'bin';
    const inName = `in_${id}.${inExt}`;
    const outName = `out_${id}.${outExt}`;
    tail = [];
    progress(0.05, 'reading file…');
    // the file is mounted, not copied: ffmpeg reads it from disk in pieces, so large recordings fit
    const dir = `/in_${id}`;
    await f.createDir(dir);
    await f.mount('WORKERFS', { blobs: [{ name: inName, data: file }] }, dir);
    onProgress = (p) => progress(0.1 + 0.88 * Math.min(1, Math.max(0, p)), 'converting…');
    progress(0.1, 'converting…');
    try {
      const code = await f.exec(['-y', '-i', `${dir}/${inName}`, ...args, outName]);
      if (code !== 0) throw new Error('Conversion failed: ' + (tail.filter(Boolean).slice(-2).join(' ') || `ffmpeg exit ${code}`));
      const data = await f.readFile(outName);
      if (!data.length) throw new Error('Conversion produced an empty file.');
      return new Blob([data.buffer], { type: mime });
    } finally {
      onProgress = null;
      await f.unmount(dir).catch(() => {});
      await f.deleteDir(dir).catch(() => {});
      await f.deleteFile(outName).catch(() => {});
    }
  });
  chain = job.catch(() => {});
  return job;
}
