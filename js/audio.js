import { baseName } from './ui.js';
import { convert } from './ffmpeg.js';

const AUDIO_EXT = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|aiff?|wma|weba|webm|mp4|mka)$/i;
const isAudio = (f) => f.type.startsWith('audio/') || f.type.startsWith('video/') || AUDIO_EXT.test(f.name);

const FORMATS = {
  mp3: { label: 'MP3', ext: 'mp3', mime: 'audio/mpeg', codec: ['-c:a', 'libmp3lame'], lossy: true, maxHz: 48000 },
  wav: { label: 'WAV', ext: 'wav', mime: 'audio/wav', codec: ['-c:a', 'pcm_s16le'] },
  flac: { label: 'FLAC', ext: 'flac', mime: 'audio/flac', codec: ['-c:a', 'flac'] },
  ogg: { label: 'OGG (Vorbis)', ext: 'ogg', mime: 'audio/ogg', codec: ['-c:a', 'libvorbis'], lossy: true },
  m4a: { label: 'M4A (AAC)', ext: 'm4a', mime: 'audio/mp4', codec: ['-c:a', 'aac'], lossy: true },
  aiff: { label: 'AIFF', ext: 'aiff', mime: 'audio/aiff', codec: ['-c:a', 'pcm_s16be'] },
};

const HZ = [['0', 'Keep original'], ['8000', '8,000 Hz'], ['11025', '11,025 Hz'], ['16000', '16,000 Hz'], ['22050', '22,050 Hz'], ['32000', '32,000 Hz'], ['44100', '44,100 Hz (CD)'], ['48000', '48,000 Hz'], ['96000', '96,000 Hz']];
const HZ_MP3 = HZ.filter(([v]) => Number(v) <= 48000);

/**
 * mode 'mp3'  → anything to MP3 (sample rate + bitrate controls)
 * mode 'flac' → FLAC (or any lossless/lossy audio) to another format
 */
export function audioTool(mode) {
  const mp3 = mode === 'mp3';
  return {
    title: mp3 ? 'MP3 converter' : 'FLAC converter',
    accept: mp3 ? 'audio/*,video/*,.flac,.m4a,.aac,.ogg,.opus,.wav,.aiff,.wma' : '.flac,audio/flac,audio/*',
    filter: isAudio,
    dropTitle: mp3 ? 'Drag &amp; Drop<br>Audio' : 'Drag &amp; Drop<br>FLAC files',
    dropHint: mp3 ? 'WAV · FLAC · OGG · M4A · AAC · AIFF · even video files — or click to browse' : 'convert FLAC to MP3, WAV, OGG, M4A or AIFF — or click to browse',
    idleText: mp3 ? 'drop audio, choose the sample rate, hit convert' : 'drop your FLACs',
    note: 'Runs entirely in your browser with ffmpeg.wasm. The first conversion downloads the engine (~30&nbsp;MB), then it is cached. Lower sample rates make smaller files (22,050&nbsp;Hz is fine for speech); 44,100&nbsp;Hz is CD quality.',
    options: [
      ...(mp3 ? [] : [{ id: 'format', label: 'Convert to', type: 'select', value: 'mp3', choices: Object.entries(FORMATS).filter(([k]) => k !== 'flac').map(([k, f]) => [k, f.label]) }]),
      { id: 'hz', label: 'Sample rate', type: 'select', value: mp3 ? '44100' : '0', choices: mp3 ? HZ_MP3 : HZ },
      { id: 'bitrate', label: 'Bitrate', type: 'select', value: '192', choices: [['64', '64 kbps'], ['96', '96 kbps'], ['128', '128 kbps'], ['192', '192 kbps'], ['256', '256 kbps'], ['320', '320 kbps']],
        show: (v) => FORMATS[v.format || 'mp3'].lossy },
      { id: 'channels', label: 'Channels', type: 'select', value: '0', choices: [['0', 'Keep original'], ['1', 'Mono'], ['2', 'Stereo']] },
    ],
    async process(file, o, progress) {
      const fmt = FORMATS[o.format || 'mp3'];
      let hz = Number(o.hz);
      if (fmt.maxHz && hz > fmt.maxHz) hz = fmt.maxHz;
      const args = ['-vn', ...fmt.codec];
      if (fmt.lossy) args.push('-b:a', `${o.bitrate}k`);
      if (hz) args.push('-ar', String(hz));
      if (Number(o.channels)) args.push('-ac', o.channels);
      const blob = await convert(file, fmt.ext, args, fmt.mime, progress);
      return { blob, name: `${baseName(file.name)}.${fmt.ext}`, info: hz ? `${hz} Hz` : null };
    },
  };
}
