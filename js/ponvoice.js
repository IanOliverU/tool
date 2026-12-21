// Pon's voice: a cute babble with one short blip per kana, like a game character "talking".
// It is not text-to-speech. Each syllable is a soft sine-like blip; blips group into short words, each word has its
// own pitch arc and a clear pause after it. Question marks rise, exclamations pop. All original synthesis.
import { audioBus } from './sounds.js';

// Japanese rows: the vowel follows the position in the row, the consonant is the row
const ROWS = [['あいうえお', ''], ['かきくけこ', 'k'], ['さしすせそ', 's'], ['たちつてと', 't'], ['なにぬねの', 'n'],
  ['はひふへほ', 'h'], ['まみむめも', 'm'], ['やいゆえよ', 'y'], ['らりるれろ', 'r'], ['わいうえを', 'w'],
  ['がぎぐげご', 'g'], ['ざじずぜぞ', 'z'], ['だぢづでど', 'd'], ['ばびぶべぼ', 'b'], ['ぱぴぷぺぽ', 'p']];
const VOWELS = 'aiueo';
const KANA = new Map();
for (const [chars, c] of ROWS) [...chars].forEach((ch, i) => KANA.set(ch, { v: VOWELS[i], c }));
for (const [ch, v] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o'], ['ぁ', 'a'], ['ぃ', 'i'], ['ぅ', 'u'], ['ぇ', 'e'], ['ぉ', 'o']]) KANA.set(ch, { v, c: '' });

// measured on a similar game-style babble: pitch 340-500 Hz (median 430), blips median 130 ms, gaps median 65 ms,
// words of 3-10 blips split by pauses over 200 ms, soft 30 ms attack, near-sine tone with a strong 2nd harmonic
const MOODS = { talk: { base: 430, rate: 1 }, happy: { base: 470, rate: 0.9 }, work: { base: 410, rate: 0.95 }, oops: { base: 360, rate: 1.1 } };
const PAUSE = { '、': 0.17, ',': 0.17, '。': 0.32, '！': 0.3, '!': 0.3, '？': 0.3, '?': 0.3, '.': 0.3, '…': 0.3 };

/** Turns a line into syllables and pauses. */
function parse(text) {
  const out = [];
  for (let ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) ch = String.fromCharCode(code - 0x60); // katakana -> hiragana
    if (PAUSE[ch]) { out.push({ gap: PAUSE[ch], mark: ch }); continue; }
    if (/\s/.test(ch)) { out.push({ gap: 0.08 }); continue; }
    if (ch === 'っ') { out.push({ gap: 0.07 }); continue; }
    if (ch === 'ー') { const last = [...out].reverse().find((s) => s.v); if (last) out.push({ v: last.v, c: '', soft: true }); continue; }
    if (ch === 'ん') { out.push({ v: 'u', c: 'n', hum: true }); continue; }
    const k = KANA.get(ch);
    if (k) { out.push({ ...k }); continue; }
    // kanji, letters, digits: two blips each, picked by the character so a line always sounds the same
    const h = ch.codePointAt(0);
    const cons = ['', 'k', 's', 't', 'h', 'm', 'r', 'g'][h % 8];
    out.push({ v: VOWELS[h % 5], c: cons }, { v: VOWELS[(h >> 3) % 5], c: '' });
  }
  return out;
}

// small seeded random so the same line always sounds the same
function rng(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
}
const SEMI = { a: 1, i: 3, u: -2, e: 1, o: -1 }; // each vowel leans a little higher or lower
const WORD_PAUSE = 0.24;

/** Splits syllables into words (3 to 6 blips) so the rhythm reads as separate words, even without spaces. */
function words(syl, rnd) {
  const out = [];
  let cur = [];
  let target = 3 + Math.floor(rnd() * 4);
  for (const s of syl) {
    if (s.gap) { if (cur.length) out.push({ list: cur, pause: s.gap, mark: s.mark }); else if (out.length) out[out.length - 1].pause += s.gap; cur = []; target = 3 + Math.floor(rnd() * 4); continue; }
    cur.push(s);
    if (cur.length >= target) { out.push({ list: cur, pause: WORD_PAUSE }); cur = []; target = 3 + Math.floor(rnd() * 4); }
  }
  if (cur.length) out.push({ list: cur, pause: 0 });
  // a word of one or two blips at the very end joins nothing; fine, short words are natural
  return out;
}

/** Schedules the babble for a line onto any AudioContext (live or offline). Returns { end, count }. */
export function scheduleBabble(ctx, dest, text, mood = 'talk', start = 0.04) {
  const m = MOODS[mood] || MOODS.talk;
  const rnd = rng(text);
  const ws = words(parse(text), rnd);
  let t = start, n = 0, walk = 0;
  for (const w of ws) {
    const k = w.list.length;
    const lift = (rnd() - 0.4) * 5; // each word starts a little higher or lower
    w.list.forEach((s, j) => {
      const last = j === k - 1;
      const len = (s.soft ? 0.17 : 0.09 + rnd() * 0.08) * m.rate; // median about 130 ms
      walk = walk * 0.5 + (rnd() - 0.5) * 3;
      const arc = Math.sin((k > 1 ? j / (k - 1) : 0.5) * Math.PI) * 2.5; // rise then fall inside a word
      let semi = Math.max(-6, Math.min(6, lift + arc + walk)) + SEMI[s.v] * 0.8;
      if (last && (w.mark === '？' || w.mark === '?')) semi += 5;
      if (last && (w.mark === '！' || w.mark === '!')) semi += 2.5;
      blip(ctx, dest, t, len, m.base * 2 ** (semi / 12), s.hum ? 0.6 : s.soft ? 0.75 : 1, last);
      t += len + (last ? 0 : (0.045 + rnd() * 0.04) * m.rate); // gap median about 65 ms inside a word
      n++;
    });
    t += w.pause * m.rate;
  }
  return { end: t, count: n };
}

/** One blip: sine plus strong 2nd and weak 3rd harmonic, soft attack, slight upward glide, quick fade. */
function blip(ctx, dest, t, len, f, amp, last) {
  const env = ctx.createGain();
  const peak = 0.055 * amp;
  const atk = Math.min(0.015, len * 0.2);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + atk);
  env.gain.setTargetAtTime(0.0001, t + atk + len * 0.2, len * 0.16);
  env.connect(dest);
  const stopAt = t + len * 1.6 + 0.03;
  const oscs = [[1, 1], [2, 0.85], [3, 0.5], [4, 0.3], [5, 0.15]].map(([k, g]) => {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * k * 0.985, t);
    o.frequency.linearRampToValueAtTime(f * k * (last ? 0.99 : 1.01), t + len);
    og.gain.value = g;
    o.connect(og).connect(env);
    o.start(t); o.stop(stopAt);
    return o;
  });
  oscs[0].onended = () => env.disconnect();
}

export function createPonVoice() {
  let nodes = null;

  function stop() {
    if (!nodes) return;
    const { out, ctx } = nodes;
    nodes = null;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
    setTimeout(() => out.disconnect(), 150);
  }

  /** Plays the babble for a line. Returns how many seconds it lasts, or 0 when sound is off. */
  function say(text, mood = 'talk') {
    stop();
    const bus = audioBus();
    if (!bus || !text) return 0;
    const { ctx, master } = bus;
    const out = ctx.createGain();
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass'; soften.frequency.value = 4200;
    out.connect(soften).connect(master);
    nodes = { out, ctx };
    const r = scheduleBabble(ctx, out, text, mood, ctx.currentTime + 0.04);
    return r.count ? r.end - ctx.currentTime : 0;
  }

  return { say, stop };
}
