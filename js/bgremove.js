import { baseName } from './ui.js';
import { decodeImage, drawToCanvas } from './image.js';

let lib = null;
const load = () => (lib ??= import('../vendor/imgly/index.js'));

const MODELS = { isnet_quint8: 'Fast (smallest download)', isnet_fp16: 'Balanced', isnet: 'Best quality (largest)' };

export const tool = {
  title: 'Background remover',
  accept: 'image/*',
  auto: true,
  filter: (f) => f.type.startsWith('image/'),
  dropTitle: 'Drag &amp; Drop<br>Images',
  dropHint: 'or click to browse · you can also paste from the clipboard',
  idleText: 'give me a picture and i’ll wash the background out',
  note: 'The AI model runs on your device (WebGPU when available, otherwise CPU). The first image downloads the model once — roughly 40–80&nbsp;MB depending on the quality you choose — then it is cached by your browser.',
  options: [
    { id: 'model', label: 'Model', type: 'select', value: 'isnet_fp16', choices: Object.entries(MODELS) },
    { id: 'fill', label: 'Background', type: 'select', value: 'none', choices: [['none', 'Transparent'], ['color', 'Solid colour']] },
    { id: 'color', label: 'Colour', type: 'color', value: '#ffffff', show: (v) => v.fill === 'color' },
    { id: 'format', label: 'Save as', type: 'select', value: 'png', choices: [['png', 'PNG'], ['webp', 'WEBP']], show: (v) => v.fill === 'none' },
  ],
  async process(file, o, progress) {
    const { removeBackground } = await load();
    progress(0.03, 'loading engine…');
    const cut = await removeBackground(file, {
      model: o.model,
      output: { format: 'image/png' },
      progress: (key, cur, total) => {
        if (key.startsWith('fetch')) progress(0.05 + 0.6 * (cur / (total || 1)), 'downloading model…');
        else progress(0.75, 'removing background…');
      },
    });
    let blob = cut;
    let ext = 'png';
    if (o.fill === 'color' || o.format === 'webp') {
      const bmp = await decodeImage(cut);
      const canvas = drawToCanvas(bmp, { background: o.fill === 'color' ? o.color : null });
      const mime = o.fill === 'color' ? 'image/png' : 'image/webp';
      ext = o.fill === 'color' ? 'png' : 'webp';
      blob = await new Promise((r) => canvas.toBlob(r, mime, 0.95));
    }
    return { blob, name: `${baseName(file.name)}-nobg.${ext}` };
  },
};
