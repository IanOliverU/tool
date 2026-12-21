// Pon, the raccoon who looks after the machine. Original drawing. Speaks Japanese (fixed lines only, never file names),
// with English subtitles.
import { el, sound } from './ui.js';
import { pip } from './sounds.js';
import { duckMusic } from './music.js';
import { createPonClips } from './ponclips.js';
import { createPonVoice } from './ponvoice.js';
import { KOKO } from './koko.js';

// Who looks after the machine: 'koko' (fox girl), 'pon' (raccoon) or 'nagi' (station girl). Change this one word to swap.
export const WHO = 'koko';
export const NAME = { koko: 'Koko', pon: 'Pon', nagi: 'Nagi' }[WHO];
let drawing = null;
const nagi = () => (drawing ||= fetch('assets/mascot/girl.svg').then((r) => r.text()));

const INK = '#2a211b';
const PON = `<svg viewBox="0 0 240 262" aria-hidden="true">
<g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
  <g class="tail">
    <path d="M82 206C40 228 4 208 8 168c2-24 18-34 30-28 10 6 0 16 2 30 3 18 20 20 46 8z" fill="#a7a9b0"/>
    <path d="M14 152c9 7 20 9 30 5-5 6-5 12-4 17-11 6-22 5-31-1 1-8 2-15 5-21zM13 194c10-5 22-6 31-1 5 8 12 11 21 12-4 8-9 13-16 16-17-3-29-13-36-27z" fill="#474a54" stroke="none"/>
  </g>
  <path d="M100 222l-10 26c-2 9 6 11 18 10 10-1 14-5 14-13l2-16zM142 222l10 26c2 9-6 11-18 10-10-1-14-5-14-13l-2-16z" fill="#474a54"/>
  <path d="M90 158c-10 24-16 50-4 68 22 14 50 14 70 0 12-18 6-44-4-68z" fill="#a7a9b0"/>
  <path d="M121 170c-20 6-30 30-24 48 14 10 34 10 48 0 6-18-4-42-24-48z" fill="#fff" stroke="none"/>
  <path d="M94 170c-24 2-36 16-34 30 2 10 14 18 28 20l6-14c-9-2-15-6-15-10 1-5 8-9 18-8z" fill="#a7a9b0"/>
  <path d="M84 208c10-2 18 4 17 12-2 8-14 9-21 3z" fill="#474a54"/>
  <g class="arm">
    <path d="M148 172c12 8 24 8 34 0l12 20c-16 14-36 14-52 2z" fill="#a7a9b0"/>
    <path d="M186 156c2-10 15-10 15 0l-1 14c14-2 20 4 17 10 5 3 4 10-1 12 3 5 0 11-6 11-2 7-12 8-22 5-10-3-12-28-2-38z" fill="#474a54"/>
  </g>
  <path d="M60 68C38 44 36 16 50 12c14-3 34 12 44 30zM182 68c22-24 24-52 10-56-14-3-34 12-44 30z" fill="#a7a9b0"/>
  <path d="M62 50c-10-12-13-25-7-27 7-1 18 7 24 17zM180 50c10-12 13-25 7-27-7-1-18 7-24 17z" fill="#474a54" stroke="none"/>
  <path d="M121 36c-48 0-78 32-78 66 0 8-6 13-14 17 7 4 13 4 18 3-3 7-8 11-14 13 12 7 23 7 31 3 12 19 33 29 57 29s45-10 57-29c8 4 19 4 31-3-6-2-11-6-14-13 5 1 11 1 18-3-8-4-14-9-14-17 0-34-30-66-78-66z" fill="#a7a9b0"/>
</g>
<path d="M121 72c-22 0-30 22-30 38-14 2-30 12-32 24 12 22 36 30 62 30s50-8 62-30c-2-12-18-22-32-24 0-16-8-38-30-38z" fill="#fff"/>
<path d="M112 98c-18-18-48-8-54 16-3 10 6 16 20 15 17-1 30-12 34-31zM130 98c18-18 48-8 54 16 3 10-6 16-20 15-17-1-30-12-34-31z" fill="#3b3e48"/>
<path d="M121 74c-6 10-7 22-4 34h8c3-12 2-24-4-34z" fill="#6d707a"/>
<g class="eye-l"><ellipse cx="87" cy="111" rx="11" ry="13" fill="#0d0b0a" stroke="#fff" stroke-width="3"/><circle cx="91" cy="106" r="4.5" fill="#fff"/></g>
<g class="eye-r"><ellipse cx="155" cy="111" rx="11" ry="13" fill="#0d0b0a" stroke="#fff" stroke-width="3"/><circle cx="159" cy="106" r="4.5" fill="#fff"/></g>
<g fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"><path class="shut-l" d="M76 114q11-13 22 0"/><path class="shut-r" d="M144 114q11-13 22 0"/></g>
<path d="M111 126q10-7 20 0-3 10-10 10t-10-10z" fill="${INK}"/>
<g stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">
  <path class="mouth-shut" d="M105 143q8 9 16 0q8 9 16 0" fill="none"/>
  <g class="mouth-open"><path d="M101 141q20 5 40 0-3 24-20 24t-20-24z" fill="#8d2b26"/><path d="M110 159q11-9 22 0-11 10-22 0z" fill="#ef8a7c" stroke="none"/><path d="M107 143l5 9 6-8z" fill="#fff" stroke="none"/></g>
</g>
<g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
  <path d="M62 72C62 34 90 20 121 20s59 14 59 52c-36-12-82-12-118 0z" fill="#2c3350"/>
  <path d="M54 76c38-22 96-22 134 0 2 10-6 14-14 11-32-13-74-13-106 0-8 3-16-1-14-11z" fill="#232942"/>
  <path d="M58 82c-12 2-16 14-14 26" fill="none"/>
  <path d="M46 116c4 26 18 38 40 38" fill="none" stroke-width="5"/>
  <rect x="34" y="94" width="20" height="30" rx="9" fill="#232942"/>
  <circle cx="90" cy="154" r="8" fill="#232942"/>
  <path d="M84 166c22 12 52 12 74 0l4 10-41 36-41-36z" fill="#d1562f"/>
  <path d="M158 168l24-6-4 16 8 10-26-2z" fill="#d1562f"/>
</g>
<circle cx="121" cy="47" r="15" fill="#f6efe0"/>
<text x="121" y="54" font-size="19" font-weight="700" text-anchor="middle" fill="#b8402e" font-family="'Noto Sans JP',sans-serif">道</text>
<g fill="#fff" font-size="13" font-weight="700" text-anchor="middle" font-family="'Geist Mono',monospace"><text x="121" y="187">kit</text><text x="121" y="199">bag</text></g>
<circle cx="70" cy="138" r="7" fill="#f0968a" opacity=".6"/><circle cx="172" cy="138" r="7" fill="#f0968a" opacity=".6"/>
<path class="spark" d="M214 96l4 13 13 4-13 4-4 13-4-13-13-4 13-4z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
</svg>`;

const ART = WHO === 'koko' ? KOKO : PON;

/** Pon as an image, for the cut-out beside the machine. */
export async function ponImage(mouthOpen, { blink = false, arm = 0, tail = 0, ears = 0 } = {}) {
  if (WHO === 'nagi') {
    const hidden = `<style>.${mouthOpen ? 'mouth-shut' : 'mouth-open'}{display:none}</style>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent((await nagi()).replace(/(<svg[^>]*>)/, `$1${hidden}`))}`;
    await img.decode();
    return img;
  }
  // one still picture of one moment of a gesture
  const hide = `.shut-l,.eye-r,${mouthOpen ? '.mouth-shut' : '.mouth-open'},${blink ? '.eyes-open' : '.eyes-shut'}{display:none}`
    + (WHO === 'koko' ? `.arm{transform:rotate(${arm}deg)}.tail{transform:rotate(${tail}deg)}.ear-l{transform:rotate(${-ears}deg)}.ear-r{transform:rotate(${ears}deg)}` : '');
  const svg = ART.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="524" ').replace('>', `><style>${hide}</style>`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return img.decode().then(() => img);
}

export function createMascot({ onSay, onTalk } = {}) {
  const jp = el('b', { class: 'jp' });
  const text = el('p', { 'aria-hidden': 'true' });
  const spoken = el('span', { class: 'sr', 'aria-live': 'polite' });
  const bubble = el('div', { class: 'pon-bubble' }, el('small', {}, NAME.toUpperCase()), jp, text, spoken);
  const art = el('button', { class: 'pon-art', title: `Ask ${NAME} to say it again`, 'aria-label': `Ask ${NAME} to say it again`, html: WHO === 'nagi' ? '' : ART });
  // beside the speech bubble only her head and shoulders are shown
  if (WHO === 'nagi') nagi().then((svg) => { art.innerHTML = svg.replace(/viewBox="[^"]*" width="\d+" height="\d+"/, 'viewBox="140 20 320 340" aria-hidden="true"'); });
  const root = el('aside', { id: 'pon' }, art, bubble);
  document.body.append(root);

  let line = ['', ''], typer = 0, touched = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const voice = createPonVoice(); // only used for a line that has no recorded clip

  const clips = createPonClips();
  let typing = false, speaking = false, turn = 0, timer = 0;
  const tell = () => onTalk?.(typing || speaking);
  /** Pon babbles the line in a cute voice (see ponvoice.js). With sound off, nothing plays. */
  function speak(words, mood) {
    voice.stop(); clips.stop();
    clearTimeout(timer);
    speaking = false;
    const mine = ++turn;
    if (!sound.on || !touched) return tell();
    // a recorded clip if there is one for this exact line, else the synthesized babble
    const seconds = clips.say(words) || voice.say(words, mood);
    if (!seconds) { pip(); return tell(); }
    duckMusic(seconds + 0.4);
    speaking = true; tell();
    timer = setTimeout(() => { if (mine === turn) { speaking = false; tell(); } }, seconds * 1000);
  }

  function say(japanese, english, mood = 'talk') {
    line = [japanese, english];
    clearInterval(typer);
    root.dataset.mood = mood;
    jp.textContent = japanese;
    spoken.textContent = english;
    bubble.hidden = false;
    speak(japanese, mood);
    onSay?.(japanese, english);
    if (reduce) { text.textContent = english; return; }
    typing = true; tell();
    let i = 0;
    text.textContent = '';
    root.classList.add('talking');
    typer = setInterval(() => {
      text.textContent = english.slice(0, (i += 2));
      if (i >= english.length) { clearInterval(typer); root.classList.remove('talking'); typing = false; tell(); }
    }, 34);
  }

  const again = () => { touched = true; say(line[0], line[1], root.dataset.mood); };
  art.onclick = again;
  // browsers only let a page speak after it has been touched: the first touch hears the current line
  const wake = () => { if (!touched) { touched = true; speak(line[0], root.dataset.mood); } };
  addEventListener('pointerdown', wake, { capture: true });
  addEventListener('keydown', wake, { capture: true });
  /** Small, along the bottom, while you are using the screen. */
  const compact = (v) => root.classList.toggle('compact', v);
  return { say, again, compact, hush: () => { voice.stop(); clips.stop(); } };
}
