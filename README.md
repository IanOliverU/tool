<p align="center"><img src="docs/banner.png" alt="Kitbag: a vending machine for your files" width="100%"></p>

<p align="center">
  <a href="docs/kitbag.mp4"><img src="docs/preview.webp" alt="Kitbag preview video" width="300"></a><br>
  <a href="docs/kitbag.mp4"><b>Watch the video with sound</b></a> (38 s)
</p>

Kitbag is a set of file tools that runs **entirely in your browser**. Nothing is uploaded.

| Tool | What it does |
|---|---|
| **BG Remover** | Removes image backgrounds with an on-device AI model (`@imgly/background-removal`, ISNet via onnxruntime-web, WebGPU/WASM). Transparent PNG/WEBP or a solid colour. |
| **Image** | PNG · JPG · JPEG · WEBP · AVIF · BMP · ICO (input also GIF/SVG). Quality, resize, transparency fill. |
| **MP3** | Any audio → MP3 with sample rate (Hz), bitrate and channel control. |
| **FLAC** | FLAC (or any audio) → MP3 · WAV · OGG · M4A · AIFF, with sample-rate control. |
| **Video** | MP4 · MOV · MKV · WEBM · AVI · GIF, or extract MP3 audio. Resolution + quality. |
| **Document** | TXT · Markdown · HTML · Word → PDF, TXT, HTML or Markdown. |
| **Table** | CSV · TSV · JSON → CSV, JSON, TSV, Markdown or HTML. |

You stand at a vending machine on a station walkway: **your file is the coin**. Drop it in, pick what to do, and the result lands in the pick-up tray.

- Finished files lie in the tray for a day. Drag them around, or open one to preview, rename, download or ZIP.
- Look all the way round: drag or use the arrow keys. Mount Fuji is behind you.
- Four seasons and eight times of day.
- Koko, the fox girl, guides you with spoken tips and English subtitles.
- Without WebGL it falls back to a flat page.

## How the street is made

Everything is built in code from primitives and canvas textures; there are no model files or downloaded art. All shop names and brands are invented.

| File | What it builds |
|---|---|
| `js/street.js` | the Kitbag machine, its screen, camera and lighting |
| `js/vend.js` | what the machine's screen shows |
| `js/show.js` | the processing animations |
| `js/coin/` | the file going into the machine |
| `js/shelf/` | the pick-up tray, its physics, storage and file viewer |
| `js/machine-deco.js` | the cut-out of Koko beside the machine |
| `js/koko.js`, `js/mascot.js` | Koko: the drawing, what she says, her voice |
| `js/sounds.js` | coin, working noises, the drop, the timer |
| `js/world/kit.js` | shared materials, textures, layout and `bake()`, which merges static meshes |
| `js/world/architecture.js` | paving, canopy, signs, railing, gates |
| `js/world/stalls.js` | the open shops |
| `js/world/city.js`, `behind.js` | sky, city, trees, trains, wires and Mount Fuji |
| `js/world/props.js` | neighbouring vending machines, bicycles, benches, cats |
| `js/world/post.js` | ambient occlusion, light shafts, haze, bloom and colour grade |

`assets/shop.glb`, `js/room.js` and `tools/` belong to the earlier indoor shop and are no longer loaded (that version is on the `backup/kitbag-shop` branch).

## Run it

No build step. Serve the folder with any static server:

```bash
npm run dev                   # or: python -m http.server 8000
```

It also deploys as-is to GitHub Pages / Netlify / Vercel (static).

## Notes

- `vendor/ffmpeg`, `vendor/util` — ffmpeg.wasm 0.12 JS wrappers. The ~30 MB wasm core is fetched on first use from unpkg and cached by the browser (override with `window.KITBAG_FFMPEG_CORE` before loading `js/main.js`).
- `vendor/imgly/index.js` — `@imgly/background-removal` 1.5.8 bundled with esbuild. Model files download from staticimgly.com on first use.
- ffmpeg.wasm runs single-threaded so no special COOP/COEP headers are needed; long videos are slow.
- Fonts (Geist Mono) load from Google Fonts with a system-monospace fallback.

## Licence

Kitbag's own code and art are [MIT](LICENSE). Bundled libraries keep their own licences, and the background remover is AGPL-3.0: see [CREDITS](CREDITS.md) before hosting it.
