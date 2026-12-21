// Short how-to tips: point at (or tab to) a part of the screen and the mascot says what it is for.
// [where to point, Japanese (also the key of the recorded clip), English]
export const HINTS = [
  ['.drop', 'ここにファイルを置いてください。', 'Drop a file here, or click to choose one.'],
  ['.offer', 'やりたいことを選んでください。', 'Switch what you want to do with this file.'],
  ['.opt:Convert to', '形式を選んでください。', 'Pick the file type you want back.'],
  ['.opt:Sample rate', 'そのままがおすすめです。', 'Sample rate: “Original” is usually best.'],
  ['.opt:Bitrate', '数字が大きいほど、音がきれいです。', 'Bitrate: higher sounds better and makes a bigger file.'],
  ['.opt:Channels', 'そのままで大丈夫です。', 'Channels: keep “Original” unless you want mono.'],
  ['.rename', '名前を変えられます。', 'Click the name to rename your file.'],
  ['.look', 'ここで確認できます。', 'Press to preview this file.'],
  ['.actions .btn:Start', '準備ができたら、スタートです。', 'Press Start when you are ready.'],
  ['.actions .btn:Add more', 'ほかのファイルも追加できます。', 'Add more files and convert them together.'],
  ['.actions .btn:Clear', '最初からやり直します。', 'Clear everything and start over.'],
  ['.actions .btn:Download', 'ここから受け取れます。', 'Save your finished file here.'],
];

/** Calls say(jp, en) after the pointer rests on something for a moment. */
export function watchHints(screen, say, quiet) {
  let timer = 0, over = null;
  const told = new Map();
  const find = (from) => {
    for (const [where, jp, en] of HINTS) {
      const [css, words] = where.split(':');
      const node = from.closest?.(css);
      if (node && (!words || node.textContent.includes(words))) return { node, jp, en };
    }
    return null;
  };
  const point = (e) => {
    const hit = find(e.target);
    if (hit?.node === over) return;
    over = hit?.node || null;
    clearTimeout(timer);
    if (!hit) return;
    timer = setTimeout(() => {
      // not while a file is being worked on, and not the same tip again straight away
      if (quiet() || Date.now() - (told.get(hit.jp) || 0) < 20000) return;
      told.set(hit.jp, Date.now());
      say(hit.jp, hit.en);
    }, 700);
  };
  screen.addEventListener('pointerover', point);
  screen.addEventListener('focusin', point);
  screen.addEventListener('pointerleave', () => { clearTimeout(timer); over = null; });
}
