import { baseName } from './ui.js';
import { makePdf, jpegBytes } from './pdf.js';

const FORMATS = {
  png: { mime: 'image/png', ext: 'png', label: 'PNG' },
  jpg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG' },
  jpeg: { mime: 'image/jpeg', ext: 'jpeg', label: 'JPEG' },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WEBP' },
  avif: { mime: 'image/avif', ext: 'avif', label: 'AVIF' },
  bmp: { mime: 'image/bmp', ext: 'bmp', label: 'BMP' },
  ico: { mime: 'image/x-icon', ext: 'ico', label: 'ICO' },
  pdf: { mime: 'application/pdf', ext: 'pdf', label: 'PDF' },
};
const LOSSY = ['jpg', 'jpeg', 'webp', 'avif'];

export async function decodeImage(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    // SVG and a few other types only decode through <img>
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

const toBlob = (canvas, mime, q) => new Promise((res) => canvas.toBlob(res, mime, q));

function bmpBlob(canvas) {
  const { width: w, height: h } = canvas;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const size = 54 + w * h * 4;
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint16(0, 0x4d42, true); v.setUint32(2, size, true); v.setUint32(10, 54, true);
  v.setUint32(14, 40, true); v.setInt32(18, w, true); v.setInt32(22, h, true);
  v.setUint16(26, 1, true); v.setUint16(28, 32, true); v.setUint32(34, w * h * 4, true);
  const out = new Uint8Array(buf, 54);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((h - 1 - y) * w + x) * 4;
      const d = (y * w + x) * 4;
      out[d] = data[s + 2]; out[d + 1] = data[s + 1]; out[d + 2] = data[s]; out[d + 3] = data[s + 3];
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

async function icoBlob(canvas) {
  const max = 256;
  let c = canvas;
  if (canvas.width > max || canvas.height > max) {
    const r = Math.min(max / canvas.width, max / canvas.height);
    c = document.createElement('canvas');
    c.width = Math.round(canvas.width * r); c.height = Math.round(canvas.height * r);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  }
  const png = new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer());
  const head = new DataView(new ArrayBuffer(22));
  head.setUint16(2, 1, true); head.setUint16(4, 1, true);
  head.setUint8(6, c.width >= 256 ? 0 : c.width); head.setUint8(7, c.height >= 256 ? 0 : c.height);
  head.setUint16(10, 1, true); head.setUint16(12, 32, true);
  head.setUint32(14, png.length, true); head.setUint32(18, 22, true);
  return new Blob([head.buffer, png], { type: 'image/x-icon' });
}

/** Draws `source` onto a canvas, optionally resized and flattened on a background colour. */
export function drawToCanvas(source, { width, height, background } = {}) {
  const sw = source.naturalWidth || source.width;
  const sh = source.naturalHeight || source.height;
  const w = width || sw, h = height || sh;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if (background) { g.fillStyle = background; g.fillRect(0, 0, w, h); }
  g.drawImage(source, 0, 0, w, h);
  return canvas;
}

export const tool = {
  title: 'Image converter',
  accept: 'image/*',
  filter: (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|bmp|gif|svg|ico)$/i.test(f.name),
  dropTitle: 'Drag &amp; Drop<br>Images',
  dropHint: 'PNG · JPG · WEBP · AVIF · GIF · BMP · SVG · ICO — or click to browse',
  idleText: 'pick a format, then drop your images',
  note: 'Conversion happens locally with your browser’s image engine. Animated GIFs are converted from their first frame. AVIF output needs a browser that can encode it (recent Chrome/Edge).',
  options: [
    { id: 'format', label: 'Convert to', type: 'select', value: 'png',
      choices: Object.entries(FORMATS).filter(([k]) => k !== 'jpeg').map(([k, f]) => [k, f.label]).concat([['jpeg', 'JPEG']]) },
    { id: 'quality', label: 'Quality', type: 'range', min: 0.1, max: 1, step: 0.01, value: 0.92, format: (v) => `${Math.round(v * 100)}%`, show: (v) => LOSSY.includes(v.format) },
    { id: 'scale', label: 'Resize', type: 'select', value: '1', choices: [['1', 'Original size'], ['0.75', '75%'], ['0.5', '50%'], ['0.25', '25%'], ['max2048', 'Fit within 2048px'], ['max1024', 'Fit within 1024px'], ['max512', 'Fit within 512px'], ['custom', 'Custom']] },
    { id: 'width', label: 'Width px (blank = auto)', type: 'number', min: 1, max: 8000, step: 1, value: '', show: (v) => v.scale === 'custom' },
    { id: 'height', label: 'Height px (blank = auto)', type: 'number', min: 1, max: 8000, step: 1, value: '', show: (v) => v.scale === 'custom' },
    { id: 'bg', label: 'Fill transparency', type: 'color', value: '#ffffff', show: (v) => ['jpg', 'jpeg'].includes(v.format) },
  ],
  async process(file, o, progress) {
    const fmt = FORMATS[o.format];
    const img = await decodeImage(file);
    progress(0.3, 'decoding…');
    const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
    let k = 1, custom = null;
    if (o.scale === 'custom') {
      // one side given keeps the shape; both given stretches to exactly that
      const cw = Math.min(8000, Math.max(0, Math.round(Number(o.width) || 0)));
      const ch = Math.min(8000, Math.max(0, Math.round(Number(o.height) || 0)));
      if (cw || ch) custom = [cw || Math.max(1, Math.round(sw * ch / sh)), ch || Math.max(1, Math.round(sh * cw / sw))];
    } else if (o.scale.startsWith('max')) k = Math.min(1, Number(o.scale.slice(3)) / Math.max(sw, sh));
    else k = Number(o.scale);
    const [w, h] = custom || [Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k))];
    const canvas = drawToCanvas(img, { width: w, height: h, background: ['jpg', 'jpeg', 'pdf'].includes(o.format) ? o.bg : null });
    img.close?.();
    progress(0.7, 'encoding…');
    let blob;
    if (o.format === 'pdf') blob = makePdf([{ jpeg: await jpegBytes(canvas), w, h, pw: Math.round(w * 0.75), ph: Math.round(h * 0.75) }]);
    else if (o.format === 'bmp') blob = bmpBlob(canvas);
    else if (o.format === 'ico') blob = await icoBlob(canvas);
    else {
      blob = await toBlob(canvas, fmt.mime, LOSSY.includes(o.format) ? o.quality : undefined);
      if (!blob || blob.type !== fmt.mime) throw new Error(`Your browser can’t encode ${fmt.label}. Try another format.`);
    }
    return { blob, name: `${baseName(file.name)}.${fmt.ext}`, info: `${w}×${h}` };
  },
};
