// Album art stored inside a music file (MP3, FLAC, M4A). Read locally; nothing is looked up online.
// coverArt(blob) -> a picture Blob, or null when the file carries none.
const MAX = 24 * 1024 * 1024; // no sensible cover is bigger than this

const bytes = async (blob, at, n) => new Uint8Array(await blob.slice(at, at + n).arrayBuffer());
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const synch = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
const latin = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

/** Only real pictures, judged by their first bytes rather than by what the tag claims. */
function image(data) {
  const type = data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg'
    : latin(data, 1, 3) === 'PNG' ? 'image/png'
      : latin(data, 0, 4) === 'RIFF' && latin(data, 8, 4) === 'WEBP' ? 'image/webp'
        : latin(data, 0, 3) === 'GIF' ? 'image/gif' : '';
  return type ? new Blob([data], { type }) : null;
}

/** ID3v2.2 / 2.3 / 2.4: the APIC (PIC) frame. */
async function id3(blob, head) {
  const version = head[3], size = synch(head, 6);
  if (size > MAX) return null;
  let tag = await bytes(blob, 10, size);
  if (head[5] & 0x80 && version < 4) tag = tag.filter((v, i) => !(v === 0 && tag[i - 1] === 0xff)); // unsynchronisation
  let i = head[5] & 0x40 ? (version === 4 ? synch(tag, 0) : u32(tag, 0) + 4) : 0; // extended header
  const old = version === 2, headLen = old ? 6 : 10;
  while (i + headLen <= tag.length && tag[i]) {
    const id = latin(tag, i, old ? 3 : 4);
    const len = old ? (tag[i + 3] << 16) | (tag[i + 4] << 8) | tag[i + 5] : version === 4 ? synch(tag, i + 4) : u32(tag, i + 4);
    if (id === 'APIC' || id === 'PIC') {
      const f = tag.subarray(i + headLen, i + headLen + len);
      const wide = f[0] === 1 || f[0] === 2;
      let p = 1;
      if (old) p += 3; else { while (f[p]) p++; p++; } // format or MIME type
      p++; // picture type
      if (wide) { while (p + 1 < f.length && (f[p] || f[p + 1])) p += 2; p += 2; } else { while (f[p]) p++; p++; } // description
      return image(f.slice(p));
    }
    i += headLen + len;
  }
  return null;
}

/** FLAC: metadata block 6 is a picture. */
async function flac(blob, at) {
  for (let last = false; !last && at + 4 <= blob.size;) {
    const h = await bytes(blob, at, 4);
    last = !!(h[0] & 0x80);
    const len = (h[1] << 16) | (h[2] << 8) | h[3];
    if ((h[0] & 0x7f) === 6) {
      const b = await bytes(blob, at + 4, Math.min(len, MAX));
      let p = 4;
      p += 4 + u32(b, p); // MIME type
      p += 4 + u32(b, p); // description
      p += 16; // width, height, depth, colours
      return image(b.slice(p + 4, p + 4 + u32(b, p)));
    }
    at += 4 + len;
  }
  return null;
}

/** M4A / MP4: moov > udta > meta > ilst > covr > data. */
async function mp4(blob) {
  async function find(from, to, path) {
    for (let at = from; at + 8 <= to;) {
      const h = await bytes(blob, at, 16);
      let len = u32(h, 0), skip = 8;
      if (len === 1) { len = u32(h, 8) * 2 ** 32 + u32(h, 12); skip = 16; }
      if (len === 0) len = to - at;
      if (len < skip) return null;
      if (latin(h, 4, 4) === path[0]) {
        const inner = at + skip + (path[0] === 'meta' ? 4 : 0);
        if (path.length > 1) return find(inner, at + len, path.slice(1));
        return len - skip - 8 > MAX ? null : image(await bytes(blob, inner + 8, len - skip - 8));
      }
      at += len;
    }
    return null;
  }
  return find(0, blob.size, ['moov', 'udta', 'meta', 'ilst', 'covr', 'data']);
}

export async function coverArt(blob) {
  try {
    const head = await bytes(blob, 0, 12);
    if (latin(head, 0, 3) === 'ID3') {
      const end = 10 + synch(head, 6);
      // some FLAC files carry an ID3 tag in front of the FLAC stream
      return (await id3(blob, head)) || (latin(await bytes(blob, end, 4), 0, 4) === 'fLaC' ? flac(blob, end + 4) : null);
    }
    if (latin(head, 0, 4) === 'fLaC') return await flac(blob, 4);
    if (latin(head, 4, 4) === 'ftyp') return await mp4(blob);
  } catch { /* a damaged tag just means no picture */ }
  return null;
}
