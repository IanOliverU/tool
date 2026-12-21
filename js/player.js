// The song preview, drawn to match the screen (the browser's own player cannot be restyled).
import { el } from './ui.js';

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PLAY = svg('<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>');
const PAUSE = svg('<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/>');
const SPEAKER = '<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/>';
const LOUD = svg(`${SPEAKER}<path d="M16 8.5a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`);
const MUTED = svg(`${SPEAKER}<path d="M16 9.500l5 5M21 9.500l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`);
const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

let loudness = 1; // the next song opens at the volume you left it

export function player(url, onError) {
  const audio = el('audio', { src: url, preload: 'metadata' });
  const play = el('button', { type: 'button', class: 'play', 'aria-label': 'Play', html: PLAY });
  const mute = el('button', { type: 'button', class: 'mute', 'aria-label': 'Mute', html: LOUD });
  const seek = el('input', { type: 'range', class: 'seek', min: 0, max: 1000, value: 0, 'aria-label': 'Position in the song' });
  const time = el('span', { class: 'time' }, '0:00');
  const volume = el('input', { type: 'range', class: 'volume', min: 0, max: 100, value: Math.round(loudness * 100), 'aria-label': 'Volume' });
  const box = el('div', { class: 'player' }, play, seek, time, mute, volume, audio);
  audio.volume = loudness;
  // the speaker button and the slider always agree
  const sound = () => {
    const silent = audio.muted || audio.volume === 0;
    const at = silent ? 0 : Math.round(audio.volume * 100);
    volume.value = at;
    volume.style.setProperty('--at', `${at}%`);
    mute.innerHTML = silent ? MUTED : LOUD;
    mute.setAttribute('aria-label', silent ? 'Unmute' : 'Mute');
  };
  const paint = () => {
    const part = audio.duration ? audio.currentTime / audio.duration : 0;
    seek.value = Math.round(part * 1000);
    seek.style.setProperty('--at', `${part * 100}%`);
    time.textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
  };
  const state = () => { play.innerHTML = audio.paused ? PLAY : PAUSE; play.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause'); };
  play.onclick = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause());
  mute.onclick = () => {
    if (audio.muted || audio.volume === 0) { audio.muted = false; if (audio.volume === 0) audio.volume = 0.5; } else audio.muted = true;
    sound();
  };
  volume.oninput = () => { loudness = volume.value / 100; audio.volume = loudness; audio.muted = false; sound(); };
  sound();
  seek.oninput = () => { if (audio.duration) audio.currentTime = (seek.value / 1000) * audio.duration; paint(); };
  for (const e of ['timeupdate', 'loadedmetadata', 'durationchange']) audio.addEventListener(e, paint);
  for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, state);
  audio.addEventListener('error', () => onError(box));
  // a player taken off the screen must not keep singing
  audio.addEventListener('play', () => { const t = setInterval(() => { if (!box.isConnected) audio.pause(); if (audio.paused) clearInterval(t); }, 400); });
  return box;
}
