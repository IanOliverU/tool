// Shared UI: sound, and the generic "drop files → options → queue" tool view.

export const $ = (sel, root = document) => root.querySelector(sel);

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid);
  return n;
}

export function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function baseName(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ---------- sound (tiny WebAudio blips; toggled from the header) ---------- */
let ctx = null;
// Browsers allow audio only after a click or key press, so sound starts off. It comes on after the first one,
// once the loader has gone, unless the visitor muted it on an earlier visit.
export const sound = { on: false };
let touched = false, lifted = false, awake = false, chosen = false;
const sleepers = [];
function wake() {
  if (awake || !touched || !lifted) return;
  awake = true;
  if (!chosen) sound.on = localStorage.getItem('kitbag.sound') !== '0';
  sleepers.forEach((fn) => fn());
}
/** Runs fn once sound may play. */
export const onWake = (fn) => { if (awake) fn(); else sleepers.push(fn); };
export function curtainUp() { lifted = true; wake(); }
// index.html catches the first click or key press (even one made before this module ran) and says so here
function touch() {
  touched = true;
  if (window.kitbagTouched.onButton) chosen = true;
  wake();
}
if (window.kitbagTouched) touch(); else addEventListener('kitbag:touch', touch, { once: true });

export function setSound(on) {
  chosen = true;
  sound.on = on;
  localStorage.setItem('kitbag.sound', on ? '1' : '0');
}

function blip(freqs, dur = 0.09, type = 'square', vol = 0.04) {
  if (!sound.on) return;
  try {
    ctx ??= window.kitbagAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    freqs.forEach((f, i) => {
      const t = ctx.currentTime + i * dur;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur);
    });
  } catch { /* audio is optional */ }
}
export const sfx = {
  drop: () => blip([520, 780]),
  coin: () => blip([1560, 2090], 0.07, 'triangle', 0.06),
  clunk: () => blip([150, 90, 60], 0.07, 'square', 0.09),
  done: () => blip([660, 880, 1320], 0.08),
  fail: () => blip([220, 160], 0.14, 'sawtooth'),
};

/* ---------- option controls, shared by the tool view and the vending machine ---------- */
export function buildOptions(options = []) {
  const box = el('div', { class: 'opts' });
  const vals = {};
  const fields = [];
  function refresh() {
    for (const { o, wrap } of fields) wrap.style.display = !o.show || o.show(vals) ? '' : 'none';
  }
  for (const o of options) {
    vals[o.id] = o.value;
    let ctrl, chips = null;
    const markChips = () => chips?.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.v === String(vals[o.id]))));
    const out = el('span', { class: 'val' });
    const sync = () => { if (o.type === 'range') out.textContent = o.format ? o.format(vals[o.id]) : vals[o.id]; };
    if (o.type === 'select') {
      ctrl = el('select', {}, o.choices.map(([v, l]) => el('option', { value: v, ...(String(v) === String(o.value) ? { selected: true } : {}) }, l)));
      ctrl.onchange = () => { vals[o.id] = ctrl.value; refresh(); markChips(); };
      // a few choices read better as buttons than as a drop-down (shown on the machine screen only, see the css)
      if (o.choices.length <= 10) {
        chips = el('div', { class: 'chips', role: 'radiogroup' }, o.choices.map(([v, l]) => el('button', {
          type: 'button', class: 'chip', role: 'radio', 'data-v': String(v),
          onclick: () => { ctrl.value = v; ctrl.onchange(); },
        }, String(l).replace(/^Fit within /, 'Max ').replace(/^Original size$/, 'Original')
          // short enough that a whole row of rates fits on the machine screen
          .replace(/^Keep original$/, 'Original').replace(/ \(CD\)$/, '').replace(/^([\d,]+) Hz$/, (_, n) => `${parseFloat((Number(n.replace(/,/g, '')) / 1000).toFixed(1))}k`).replace(/ kbps$/, 'k'))));
      }
    } else if (o.type === 'check') {
      ctrl = el('input', { type: 'checkbox', ...(o.value ? { checked: true } : {}) });
      ctrl.onchange = () => { vals[o.id] = ctrl.checked; refresh(); };
    } else {
      ctrl = el('input', { type: o.type, value: o.value, min: o.min, max: o.max, step: o.step });
      ctrl.oninput = () => { vals[o.id] = o.type === 'range' || o.type === 'number' ? Number(ctrl.value) : ctrl.value; sync(); refresh(); };
    }
    sync();
    const wrap = el('label', { class: 'opt' + (o.type === 'check' ? ' check' : '') },
      o.type === 'check' ? [ctrl, el('span', { class: 'sw' }), o.label] : [el('span', { class: 'lab' }, o.label), chips, ctrl], o.type === 'range' ? out : null);
    markChips();
    fields.push({ o, wrap });
    box.append(wrap);
  }
  refresh();
  return { el: box, vals };
}

/* ---------- generic tool view ---------- */
/**
 * cfg: {
 *   title, accept, dropTitle, dropHint, auto, note,
 *   options: [{ id, label, type: 'select'|'range'|'number'|'check'|'color', ..., show(vals) }],
 *   process(file, opts, progress(0..1, label?)) -> { blob, name, info? }
 * }
 */
export function createTool(cfg) {
  const root = el('section');
  const mood = el('p', { class: 'mood' }, cfg.idleText || 'drop something in');
  const input = el('input', { type: 'file', accept: cfg.accept, multiple: true });
  const drop = el('label', { class: 'drop' },
    el('strong', { html: cfg.dropTitle || 'Drag &amp; Drop<br>Files' }),
    el('span', {}, cfg.dropHint || 'or click to browse'),
    el('em', {}, 'ドラッグ＆ドロップ'),
    input);
  const optsBox = el('div');
  const queue = el('ul', { class: 'queue' });
  const goBtn = el('button', { class: 'btn', disabled: true }, cfg.actionLabel || 'Convert');
  const allBtn = el('button', { class: 'btn ghost', disabled: true }, 'Download all');
  const clearBtn = el('button', { class: 'btn ghost', disabled: true }, 'Clear');
  const actions = el('div', { class: 'actions' }, cfg.auto ? null : goBtn, allBtn, clearBtn);

  root.append(
    el('h1', { class: 'tool-title' }, cfg.title, cfg.jp ? el('small', { class: 'jp' }, cfg.jp) : null),
    mood, drop, optsBox, actions, queue,
    cfg.note ? el('p', { class: 'note', html: cfg.note }) : null,
  );

  const setMood = (m, text) => {
    mood.textContent = text;
  };

  const options = buildOptions(cfg.options);
  const vals = options.vals;
  optsBox.append(options.el);

  /* queue */
  const items = [];
  let busy = false;

  function addFiles(list) {
    const files = [...list].filter((f) => !cfg.filter || cfg.filter(f));
    if (!files.length) { setMood('error', 'that file type is not supported here'); sfx.fail(); return; }
    sfx.drop();
    for (const file of files) {
      const thumb = el('div', { class: 'thumb' }, file.type.startsWith('image/') ? el('img', { src: URL.createObjectURL(file), alt: '' }) : (file.name.split('.').pop() || '').toUpperCase().slice(0, 4));
      const sub = el('div', { class: 'sub' }, `${fmtSize(file.size)} · waiting`);
      const bar = el('i');
      const side = el('div');
      const row = el('li', { class: 'item' }, thumb,
        el('div', { class: 'meta' }, el('div', { class: 'name', title: file.name }, file.name), sub, el('div', { class: 'bar' }, bar)), side);
      queue.append(row);
      items.push({ file, row, thumb, sub, bar, side, state: 'idle', result: null });
    }
    update();
    if (cfg.auto) run();
  }

  function update() {
    const pending = items.some((i) => i.state === 'idle');
    goBtn.disabled = busy || !pending;
    allBtn.disabled = !items.some((i) => i.result);
    clearBtn.disabled = busy || !items.length;
    if (!busy) {
      const done = items.filter((i) => i.result).length;
      if (!items.length) setMood('idle', cfg.idleText || 'drop something in');
      else if (pending) setMood('idle', `${items.filter((i) => i.state === 'idle').length} ready`);
      else if (done) setMood('happy', `done — ${done} file${done > 1 ? 's' : ''}`);
    }
  }

  async function run() {
    if (busy) return;
    busy = true;
    update();
    for (const it of items) {
      if (it.state !== 'idle') continue;
      it.state = 'running';
      setMood('work', `working on ${it.file.name}…`);
      it.sub.className = 'sub';
      const progress = (p, label) => {
        it.bar.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`;
        if (label) it.sub.textContent = label;
      };
      try {
        progress(0.02, 'starting…');
        const res = await cfg.process(it.file, { ...vals }, progress);
        it.result = res;
        it.state = 'done';
        progress(1);
        it.sub.className = 'sub ok';
        it.sub.textContent = `${fmtSize(it.file.size)} → ${fmtSize(res.blob.size)}${res.info ? ' · ' + res.info : ''}`;
        if (res.blob.type.startsWith('image/')) {
          it.thumb.replaceChildren(el('img', { src: URL.createObjectURL(res.blob), alt: '' }));
        }
        it.side.replaceChildren(el('button', { class: 'btn', onclick: () => download(res.blob, res.name) }, 'Download'));
        sfx.done();
      } catch (e) {
        console.error(e);
        it.state = 'error';
        it.sub.className = 'sub err';
        it.sub.textContent = e?.message || String(e);
        it.bar.style.width = '0';
        it.side.replaceChildren(el('button', { class: 'btn ghost', onclick: () => { it.state = 'idle'; it.sub.className = 'sub'; it.sub.textContent = 'waiting'; it.side.replaceChildren(); update(); if (cfg.auto) run(); } }, 'Retry'));
        sfx.fail();
      }
    }
    busy = false;
    update();
    if (items.some((i) => i.state === 'error') && !items.some((i) => i.state === 'idle')) {
      const ok = items.filter((i) => i.result).length;
      if (!ok) setMood('error', 'something went wrong — see the error below');
    }
  }

  goBtn.onclick = run;
  allBtn.onclick = () => {
    items.filter((i) => i.result).forEach((i, n) => setTimeout(() => download(i.result.blob, i.result.name), n * 250));
  };
  clearBtn.onclick = () => { items.length = 0; queue.replaceChildren(); update(); };

  input.onchange = () => { addFiles(input.files); input.value = ''; };
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  // allow dropping anywhere on the page section
  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => { if (e.target !== drop && !drop.contains(e.target)) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
  // paste images from the clipboard
  const onPaste = (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) addFiles(fs); };
  document.addEventListener('paste', onPaste);

  return { el: root, destroy: () => document.removeEventListener('paste', onPaste) };
}
