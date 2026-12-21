import { baseName } from './ui.js';
import { convert } from './ffmpeg.js';

const VIDEO_EXT = /\.(mp4|m4v|mov|mkv|webm|avi|flv|wmv|mpg|mpeg|3gp|ogv|ts)$/i;

const FORMATS = {
  mp4: { label: 'MP4 (H.264)', ext: 'mp4', mime: 'video/mp4' },
  webm: { label: 'WEBM (VP8)', ext: 'webm', mime: 'video/webm' },
  mov: { label: 'MOV', ext: 'mov', mime: 'video/quicktime' },
  mkv: { label: 'MKV', ext: 'mkv', mime: 'video/x-matroska' },
  avi: { label: 'AVI', ext: 'avi', mime: 'video/x-msvideo' },
  gif: { label: 'Animated GIF', ext: 'gif', mime: 'image/gif' },
  mp3: { label: 'MP3 (audio only)', ext: 'mp3', mime: 'audio/mpeg' },
};
const CRF = { high: 20, balanced: 26, small: 32 };

export const tool = {
  title: 'Video converter',
  accept: 'video/*,.mkv,.avi,.mov,.flv,.wmv,.ts',
  filter: (f) => f.type.startsWith('video/') || VIDEO_EXT.test(f.name),
  dropTitle: 'Drag &amp; Drop<br>Videos',
  dropHint: 'MP4 · MOV · MKV · WEBM · AVI · FLV … — or click to browse',
  idleText: 'drop a video, pick the format',
  note: 'Runs in your browser with ffmpeg.wasm (single-threaded), so it’s slower than desktop software — short clips convert quickly, long films will take a while. Keep the tab open while it works. Files over ~1&nbsp;GB may run out of memory.',
  options: [
    { id: 'format', label: 'Convert to', type: 'select', value: 'mp4', choices: Object.entries(FORMATS).map(([k, f]) => [k, f.label]) },
    { id: 'res', label: 'Resolution', type: 'select', value: '0', choices: [['0', 'Original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']], show: (v) => v.format !== 'mp3' },
    { id: 'quality', label: 'Quality', type: 'select', value: 'balanced', choices: [['high', 'High (bigger file)'], ['balanced', 'Balanced'], ['small', 'Small file']], show: (v) => !['gif', 'mp3'].includes(v.format) },
    { id: 'fps', label: 'GIF frame rate', type: 'select', value: '12', choices: [['8', '8 fps'], ['12', '12 fps'], ['15', '15 fps'], ['20', '20 fps']], show: (v) => v.format === 'gif' },
    { id: 'mute', label: 'Remove audio', type: 'check', value: false, show: (v) => !['gif', 'mp3'].includes(v.format) },
  ],
  async process(file, o, progress) {
    const fmt = FORMATS[o.format];
    const h = Number(o.res);
    const scale = h ? `scale=-2:'min(${h},ih)'` : null;
    const crf = String(CRF[o.quality]);
    let args;
    if (o.format === 'mp3') {
      args = ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k'];
    } else if (o.format === 'gif') {
      const w = h ? `scale=-2:'min(${h},ih)'` : 'scale=480:-2';
      args = ['-vf', `fps=${o.fps},${w}:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`, '-an', '-loop', '0'];
    } else {
      args = [];
      if (scale) args.push('-vf', scale);
      if (o.format === 'webm') {
        args.push('-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '5', '-crf', String(Number(crf) - 10), '-b:v', o.quality === 'high' ? '3M' : o.quality === 'small' ? '600k' : '1500k');
        if (!o.mute) args.push('-c:a', 'libvorbis', '-b:a', '128k');
      } else if (o.format === 'avi') {
        args.push('-c:v', 'mpeg4', '-q:v', o.quality === 'high' ? '3' : o.quality === 'small' ? '8' : '5');
        if (!o.mute) args.push('-c:a', 'libmp3lame', '-b:a', '192k');
      } else {
        args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', crf, '-pix_fmt', 'yuv420p');
        if (!o.mute) args.push('-c:a', 'aac', '-b:a', '160k');
        if (o.format !== 'mkv') args.push('-movflags', '+faststart');
      }
      if (o.mute) args.push('-an');
    }
    const blob = await convert(file, fmt.ext, args, fmt.mime, progress);
    return { blob, name: `${baseName(file.name)}.${fmt.ext}` };
  },
};
