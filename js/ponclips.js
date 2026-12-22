// Pon's recorded lines: small audio files rendered ahead of time (assets/voice), looked up by the exact Japanese text.
import { audioBus } from './sounds.js';

export function createPonClips() {
  let list = {}, playing = null, ticket = 0;
  const buffers = new Map();
  fetch('assets/voice/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).then((m) => { list = m; }).catch(() => {});

  function stop() {
    ticket++;
    try { playing?.stop(); } catch { /* already ended */ }
    playing = null;
  }

  /** Plays the clip for this line and returns its length in seconds; 0 when there is none or sound is off. */
  function say(text) {
    stop();
    const clip = list[text], bus = audioBus();
    if (!clip || !bus) return 0;
    const { ctx, master } = bus;
    const mine = ticket;
    if (!buffers.has(clip.file)) {
      buffers.set(clip.file, fetch(`assets/voice/${clip.file.split('/').pop()}`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)));
    }
    buffers.get(clip.file).then((buffer) => {
      if (mine !== ticket) return; // she has moved on to another line
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffer;
      gain.gain.value = 0.8;
      src.connect(gain).connect(master);
      src.onended = () => gain.disconnect();
      src.start();
      playing = src;
    }).catch(() => buffers.delete(clip.file));
    return clip.duration;
  }

  return { say, stop };
}
